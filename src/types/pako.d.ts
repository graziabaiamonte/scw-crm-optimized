// pako 1.x non porta i suoi tipi: qui solo quello che usa il CRM
// (src/lib/compressione-locale.ts).
declare module "pako" {
  export function deflateRaw(
    data: string | Uint8Array,
    options?: { level?: number },
  ): Uint8Array;
  export function inflateRaw(
    data: Uint8Array,
    options: { to: "string" },
  ): string;
}
