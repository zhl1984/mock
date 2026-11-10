"""Compatible requests share one generation call without sharing mutable decoder state across threads."""
import threading
import unittest
from inference_batcher import InferenceBatcher


class Engine:
    def __init__(self):
        self.batches = []
        self.started = threading.Event()
        self.release = threading.Event()

    def complete_batch(self, messages, tokens, temperature):
        self.batches.append((messages, tokens, temperature))
        self.started.set()
        if not self.release.wait(3): raise RuntimeError('test barrier timed out')
        return ['result-' + message for message in messages]


class BatchTest(unittest.TestCase):
    def test_two_compatible_requests_batch_and_results_keep_their_owner(self):
        engine = Engine(); engine.release.set()
        worker = InferenceBatcher(engine, wait_seconds=0.03)
        worker.start()
        try:
            first, second = worker.submit('a', 128, 0), worker.submit('b', 128, 0)
            self.assertEqual(first.result(3), 'result-a')
            self.assertEqual(second.result(3), 'result-b')
            self.assertEqual(engine.batches, [(['a', 'b'], 128, 0)])
        finally: worker.close()

    def test_parameters_are_not_mixed_and_queue_is_bounded(self):
        engine = Engine(); worker = InferenceBatcher(engine, queue_size=1, wait_seconds=0)
        worker.start()
        try:
            first = worker.submit('a', 128, 0)
            self.assertTrue(engine.started.wait(3))
            second = worker.submit('b', 64, 0.5)
            with self.assertRaises(ValueError): worker.submit('overflow', 64, 0)
            engine.release.set()
            self.assertEqual(first.result(3), 'result-a')
            self.assertEqual(second.result(3), 'result-b')
            self.assertEqual(len(engine.batches), 2)
        finally:
            engine.release.set(); worker.close()

    def test_cancelled_requests_and_shutdown_do_not_retain_result_data(self):
        engine = Engine(); worker = InferenceBatcher(engine, wait_seconds=0.03)
        future = worker.submit('cancelled', 128, 0); future.cancel()
        engine.release.set(); worker.start()
        try:
            self.assertEqual(worker.submit('live', 128, 0).result(3), 'result-live')
            self.assertEqual(engine.batches, [(['live'], 128, 0)])
        finally: worker.close()
        with self.assertRaises(ValueError): worker.submit('closed', 128, 0)


if __name__ == '__main__': unittest.main()
