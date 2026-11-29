// Pure TypeScript types, action catalog, and billing prices for `kotsu_vision`.
// Kept strictly free of `.wasm` imports so `node --test` (`npm run test:node`) can import schemas safely.

export const VISION_ACTIONS = [
  "register_image",
  "inspect_image",
  "zoom_region",
  "analyze_color_pantone",
  "analyze_composition",
  "check_ai_and_forensics",
  "diff_images",
  "read_text_and_locate",
  "verify_entity",
  "audit_provenance",
  "find_objects",
  "count_elements",
  "analyze_depth_and_scale",
] as const;

export type VisionAction = (typeof VISION_ACTIONS)[number];

export interface VisionImageBlock {
  type: "image";
  data: string;
  mimeType: string;
}

export interface VisionToolInput {
  action: VisionAction;
  image?: string;
  image_source?: string;
  image_handle?: string;
  bbox?: number[];
  ref_image?: string;
  target_image?: string;
  image_a?: string;
  image_b?: string;
  target_bbox?: number[];
  query?: string;
  queries?: string[];
  prompt_text?: string;
  k?: number;
  grid_cols?: number;
  grid_rows?: number;
  score_threshold?: number;
  use_neural_detector?: boolean;
  include_matte?: boolean;
  pad_px?: number;
  max_edge?: number;
  allow_downscale?: boolean;
}

export interface VisionToolResult {
  structured: Record<string, unknown>;
  text: string;
  isError: boolean;
  images?: VisionImageBlock[];
}

export function visionPriceMicro(action: VisionAction, useNeural?: boolean): number {
  switch (action) {
    case "register_image":
      return 0;
    case "inspect_image":
    case "zoom_region":
    case "analyze_color_pantone":
    case "analyze_composition":
    case "audit_provenance":
    case "read_text_and_locate":
      return 10_000;
    case "check_ai_and_forensics":
      return useNeural ? 20_000 : 10_000;
    case "diff_images":
    case "verify_entity":
    case "find_objects":
    case "count_elements":
    case "analyze_depth_and_scale":
      return 20_000;
  }
}
