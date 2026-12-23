/** Works out what a file really is from its first bytes, not its name. */
export type FileCheck = { ok: true; mime: string } | { ok: false; error: string };

export const MAX_FILE_BYTES = 20 * 1024 * 1024;

export function checkFile(name: string, bytes: Buffer): FileCheck {
  if (bytes.length === 0) return { ok: false, error: "This file is empty." };
  if (bytes.length > MAX_FILE_BYTES) return { ok: false, error: "This file is bigger than 20 MB. Split it or save a smaller copy." };
  const head = bytes.subarray(0, 1024).toString("latin1");
  if (head.includes("%PDF-")) {
    if (bytes.includes("/Encrypt"))
      return {
        ok: false,
        error: "This PDF is locked with a password. Open it, choose Print, save it as a new PDF, then drop in the new one.",
      };
    return { ok: true, mime: "application/pdf" };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ok: true, mime: "image/jpeg" };
  if (head.startsWith("\x89PNG")) return { ok: true, mime: "image/png" };
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return { ok: true, mime: "image/webp" };
  if (/ftyp(heic|heix|mif1|hevc)/.test(head.slice(0, 32)))
    return { ok: false, error: "This is an iPhone HEIC photo. Take a screenshot of it, or save it as JPG, and drop that in." };
  if (/\.(csv|txt)$/i.test(name) && !bytes.includes(0)) return { ok: true, mime: "text/plain" };
  if (/\.(xlsx?|docx?)$/i.test(name)) return { ok: false, error: "Save this Word or Excel file as a PDF first, then drop that in." };
  return { ok: false, error: "Tarsi can read PDFs, JPG or PNG photos, and CSV or TXT files." };
}
