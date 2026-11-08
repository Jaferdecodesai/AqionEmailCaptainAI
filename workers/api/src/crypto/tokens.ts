function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function copyBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

async function importKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", copyBuffer(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptRefreshToken(plaintext: string, key: Uint8Array): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cryptoKey = await importKey(key);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: copyBuffer(iv) }, cryptoKey, copyBuffer(new TextEncoder().encode(plaintext))),
  );
  const packed = new Uint8Array(iv.length + cipher.length);
  packed.set(iv, 0);
  packed.set(cipher, iv.length);
  return bytesToBase64Url(packed);
}

export async function decryptRefreshToken(ciphertext: string, key: Uint8Array): Promise<string> {
  const packed = base64UrlToBytes(ciphertext);
  const iv = packed.slice(0, 12);
  const cipher = packed.slice(12);
  const cryptoKey = await importKey(key);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: copyBuffer(iv) }, cryptoKey, copyBuffer(cipher));
  return new TextDecoder().decode(plain);
}
