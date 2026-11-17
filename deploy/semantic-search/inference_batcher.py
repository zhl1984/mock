"""Bounded, in-memory microbatches serialize shared decoder state while serving concurrent requests."""
import queue
import threading
import time
from concurrent.futures import Future


class InferenceBatcher:
    """One generation thread combines at most two compatible requests; nothing is persisted."""
    def __init__(self, engine, max_batch=2, queue_size=8, wait_seconds=0.03):
        if max_batch not in (1, 2) or not 1 <= queue_size <= 32 or not 0 <= wait_seconds <= 0.1:
            raise ValueError('多模态批处理参数无效')
        self.engine = engine
        self.max_batch = max_batch
        self.queue = queue.Queue(maxsize=queue_size)
        self.wait_seconds = wait_seconds
        self.stopping = threading.Event()
        self.lock = threading.Lock()
        self.active = 0
        self.thread = threading.Thread(target=self._run, name='multimodal-batches', daemon=True)

    def start(self):
        """The ASGI lifespan owns exactly one model execution thread."""
        self.thread.start()

    def submit(self, messages, tokens, temperature):
        """Reject overload before retaining more input images or leaving callers waiting forever."""
        future = Future()
        with self.lock:
            if self.stopping.is_set(): raise ValueError('多模态服务正在关闭')
            try: self.queue.put_nowait((messages, tokens, temperature, future))
            except queue.Full as exc: raise ValueError('多模态队列已满，请稍后重试') from exc
        return future

    def close(self):
        """Cancel queued data and finish the current bounded generation before releasing the model."""
        with self.lock:
            self.stopping.set()
            while True:
                try:
                    job = self.queue.get_nowait()
                    if job: job[3].cancel()
                except queue.Empty: break
            self.queue.put_nowait(None)
        if self.thread.is_alive(): self.thread.join()

    def _run(self):
        """Keep incompatible generation settings separate and route each output to its own future."""
        carry = None
        while not self.stopping.is_set():
            first = carry or self.queue.get()
            carry = None
            if first is None: break
            if first[3].cancelled(): continue
            batch = [first]
            deadline = time.monotonic() + self.wait_seconds
            while len(batch) < self.max_batch:
                remaining = deadline - time.monotonic()
                if remaining <= 0: break
                try: next_job = self.queue.get(timeout=remaining)
                except queue.Empty: break
                if next_job is None: break
                if next_job[3].cancelled(): continue
                if next_job[1:3] != first[1:3]:
                    carry = next_job
                    break
                batch.append(next_job)
            # Once marked running, cancellation cannot race with publishing a result.
            batch = [job for job in batch if job[3].set_running_or_notify_cancel()]
            if not batch: continue
            with self.lock: self.active = len(batch)
            try:
                outputs = self.engine.complete_batch([job[0] for job in batch], first[1], first[2])
                if not isinstance(outputs, list) or len(outputs) != len(batch) or any(not isinstance(text, str) or not text.strip() for text in outputs):
                    raise ValueError('多模态批响应数量或内容无效')
                for job, text in zip(batch, outputs): job[3].set_result(text)
            except Exception as exc:
                for job in batch: job[3].set_exception(exc)
            finally:
                with self.lock: self.active = 0
        if carry: carry[3].cancel()
