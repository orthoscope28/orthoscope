/**
 * Empty build-time stub for the default public static build.
 *
 * `next.config.ts` replaces `@/lib/atlas` with this module only when the owner-preview
 * atlas switch is off. Constant folding removes the dead atlas branches, and this stub
 * keeps atlas library code, copy and data paths out of the public JavaScript bundle.
 * The owner-preview and full builds use the real `lib/atlas.ts`.
 */
module.exports = {};
