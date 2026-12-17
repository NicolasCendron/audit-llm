/**
 * Módulos virtuales del plugin plugins/auditData.ts (datos leídos de results/ y projects/).
 * Un `declare module` ambiental no puede importar tipos por ruta relativa: aquí van como
 * `unknown` y src/data/ los tipa (Results, SourceIndex, Figure).
 */
declare module "virtual:audit/results" {
  const results: unknown;
  export default results;
}

declare module "virtual:audit/sources" {
  const sources: unknown;
  export default sources;
}

declare module "virtual:audit/figures" {
  const figures: unknown;
  export default figures;
}

declare module "virtual:audit/slides" {
  const slides: unknown;
  export default slides;
}

declare module "virtual:audit/seeds" {
  const seeds: unknown;
  export default seeds;
}
