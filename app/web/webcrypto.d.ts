/**
 * The parts of WebCrypto that `src/seal.ts` uses and TypeScript's own types
 * for a page do not have yet. No page seals or opens anything: the app and the
 * site share code with what does, such as `src/profile.ts`.
 */
interface SubtleCrypto {
  importKey(
    format: "raw-seed" | "raw-public",
    keyData: BufferSource,
    algorithm: string,
    extractable: boolean,
    keyUsages: readonly ("encapsulateBits" | "decapsulateBits")[],
  ): Promise<CryptoKey>;
  exportKey(format: "raw-public", key: CryptoKey): Promise<ArrayBuffer>;
  getPublicKey(key: CryptoKey, keyUsages: readonly "encapsulateBits"[]): Promise<CryptoKey>;
  encapsulateBits(algorithm: string, key: CryptoKey): Promise<{ sharedKey: ArrayBuffer; ciphertext: ArrayBuffer }>;
  decapsulateBits(algorithm: string, key: CryptoKey, ciphertext: BufferSource): Promise<ArrayBuffer>;
}
