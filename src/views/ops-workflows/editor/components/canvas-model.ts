import type {
  WorkflowGraph,
  WorkflowLink,
  WorkflowNode,
} from "@/api/ops-workflows";

export interface Point {
  x: number;
  y: number;
}
export const cardWidth = 250;
export const headerHeight = 38;
export const portHeight = 24;
export const colors = {
  MODEL: "#b69bdd",
  CLIP: "#e7c575",
  VAE: "#da847e",
  CONDITIONING: "#dfaa75",
  LATENT: "#d99bbc",
  IMAGE: "#85b4cf",
};
type Kind = keyof typeof colors;
export interface NodeSpec {
  inputs: Record<string, Kind>;
  outputs: Kind[];
  defaults: Record<string, string | number>;
}

// Defaults use the same keys as ComfyUI widget values.
const latent = { width: 512, height: 512, batch_size: 1 };
export const catalog: Record<string, NodeSpec> = {
  CheckpointLoaderSimple: {
    inputs: {},
    outputs: ["MODEL", "CLIP", "VAE"],
    defaults: { ckpt_name: "" },
  },
  CLIPTextEncode: {
    inputs: { clip: "CLIP" },
    outputs: ["CONDITIONING"],
    defaults: { text: "" },
  },
  EmptyLatentImage: { inputs: {}, outputs: ["LATENT"], defaults: latent },
  KSampler: {
    inputs: {
      model: "MODEL",
      positive: "CONDITIONING",
      negative: "CONDITIONING",
      latent_image: "LATENT",
    },
    outputs: ["LATENT"],
    defaults: {
      seed: 0,
      control_after_generate: "randomize",
      steps: 20,
      cfg: 8,
      sampler_name: "euler",
      scheduler: "simple",
      denoise: 1,
    },
  },
  VAEDecode: {
    inputs: { samples: "LATENT", vae: "VAE" },
    outputs: ["IMAGE"],
    defaults: {},
  },
  SaveImage: {
    inputs: { images: "IMAGE" },
    outputs: [],
    defaults: { filename_prefix: "ComfyUI" },
  },
  CLIPLoader: {
    inputs: {},
    outputs: ["CLIP"],
    defaults: { clip_name: "", type: "stable_diffusion", device: "default" },
  },
  VAELoader: { inputs: {}, outputs: ["VAE"], defaults: { vae_name: "" } },
  UNETLoader: {
    inputs: {},
    outputs: ["MODEL"],
    defaults: { unet_name: "", weight_dtype: "default" },
  },
  ModelSamplingAuraFlow: {
    inputs: { model: "MODEL" },
    outputs: ["MODEL"],
    defaults: { shift: 1.73 },
  },
  EmptySD3LatentImage: {
    inputs: {},
    outputs: ["LATENT"],
    defaults: { ...latent, width: 1024, height: 1024 },
  },
};
export const choices: Record<string, string[]> = {
  weight_dtype: ["default", "fp8_e4m3fn", "fp8_e4m3fn_fast", "fp8_e5m2"],
  device: ["default", "cpu"],
  control_after_generate: ["fixed", "increment", "decrement", "randomize"],
  scheduler: [
    "simple",
    "sgm_uniform",
    "karras",
    "exponential",
    "ddim_uniform",
    "beta",
    "normal",
    "linear_quadratic",
    "kl_optimal",
  ],
  sampler_name:
    "euler euler_cfg_pp euler_ancestral euler_ancestral_cfg_pp heun heunpp2 exp_heun_2_x0 exp_heun_2_x0_sde dpm_2 dpm_2_ancestral lms dpm_fast dpm_adaptive dpmpp_2s_ancestral dpmpp_2s_ancestral_cfg_pp dpmpp_sde dpmpp_sde_gpu dpmpp_2m dpmpp_2m_cfg_pp dpmpp_2m_sde dpmpp_2m_sde_gpu dpmpp_2m_sde_heun dpmpp_2m_sde_heun_gpu dpmpp_3m_sde dpmpp_3m_sde_gpu ddpm lcm ipndm ipndm_v deis cfgpp_ud10_ab res_multistep res_multistep_cfg_pp res_multistep_ancestral res_multistep_ancestral_cfg_pp gradient_estimation gradient_estimation_cfg_pp er_sde seeds_2 seeds_3 sa_solver sa_solver_pece ddim uni_pc uni_pc_bh2".split(
      " ",
    ),
  type: "stable_diffusion stable_cascade sd3 stable_audio mochi ltxv pixart cosmos lumina2 wan hidream chroma ace omnigen2 qwen_image hunyuan_image flux2 ovis longcat_image cogvideox lens pixeldit ideogram4 boogu krea2 joyimage mage minimax yue2 flux3 moss_image fibo2 pan2".split(
    " ",
  ),
};

// Unknown node types from saved graphs retain their parameters and position.
export function specFor(type: string): NodeSpec {
  return Object.prototype.hasOwnProperty.call(catalog, type)
    ? catalog[type]
    : { inputs: {}, outputs: [], defaults: {} };
}

// Widget defaults fill absent fields without rewriting the imported graph.
export function fields(node: WorkflowNode) {
  return { ...specFor(node.type).defaults, ...node.params };
}

// Height mirrors the fixed port rows and variable text widget in the node card.
export function cardHeight(node: WorkflowNode) {
  const spec = specFor(node.type);
  return (
    headerHeight +
    portHeight *
      Math.max(Object.keys(spec.inputs).length, spec.outputs.length) +
    Object.keys(fields(node)).reduce(
      (height, key) => height + (key === "text" ? 88 : 30),
      0,
    ) +
    10
  );
}

// Each input has one producer. Other consumers of the same output stay connected.
export function connect(
  graph: WorkflowGraph,
  link: WorkflowLink,
): WorkflowGraph | undefined {
  const source = graph.nodes.find((node) => node.id === link.from);
  const target = graph.nodes.find((node) => node.id === link.to);
  if (!source || !target || source.id === target.id) return;
  const kind = specFor(target.type).inputs[link.input];
  if (
    !kind ||
    kind !== link.output ||
    !specFor(source.type).outputs.includes(kind)
  )
    return;
  return {
    ...graph,
    links: [
      ...graph.links.filter(
        (old) => old.to !== link.to || old.input !== link.input,
      ),
      link,
    ],
  };
}

// Endpoints coincide with the socket centers on each side of the card.
export function socket(
  node: WorkflowNode,
  key: string,
  output: boolean,
): Point | undefined {
  const spec = specFor(node.type);
  const names: readonly string[] = output
    ? spec.outputs
    : Object.keys(spec.inputs);
  const index = names.indexOf(key);
  if (index < 0) return;
  return {
    x: node.x + (output ? cardWidth - 9 : 9),
    y: node.y + headerHeight + (index + 0.5) * portHeight,
  };
}

// Control points stay horizontal at the sockets even when a wire runs backwards.
export function wire(start: Point, end: Point) {
  const bend = Math.max(48, Math.abs(end.x - start.x) * 0.48);
  return `M ${start.x} ${start.y} C ${start.x + bend} ${start.y}, ${end.x - bend} ${end.y}, ${end.x} ${end.y}`;
}
