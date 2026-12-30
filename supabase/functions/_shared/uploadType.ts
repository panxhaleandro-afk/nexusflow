// Decides from the content, not the name, whether a client may upload a file. This is not a virus scan.
export const UPLOAD_ACCEPT = ".pdf,.jpg,.jpeg,.png,.heic,.heif,.docx,.xlsx,.csv,.xml";
export const MAX_UPLOAD = 20 * 1024 * 1024;
export interface CheckedUpload { name: string; type: string }

const DOWNLOAD = "application/octet-stream"; // never opened by the browser itself
const HEIC = ["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1", "heif"];
const WEB_PAGE = /<!doctype\s+(html|svg)|<([\w-]+:)?(html|svg|script)[\s>/]|["']http:\/\/www\.w3\.org\/(1999\/xhtml|2000\/svg)["']/i;

/** Null when refused. A right file with a missing or wrong extension gets the right one. */
export function checkUpload(name: string, bytes: Uint8Array): CheckedUpload | null {
  const extension = name.match(/\.([a-z0-9]{1,5})$/i)?.[1].toLowerCase() ?? "";
  const starts = (...head: number[]) => bytes.length >= head.length && head.every((b, i) => bytes[i] === b);
  const latin = (from: number, to?: number) => new TextDecoder("latin1").decode(bytes.subarray(from, to));
  const as = (type: string, ...extensions: string[]) => ({ name: extensions.includes(extension) ? name : `${name}.${extensions[0]}`, type });

  if (latin(0, 1024).includes("%PDF-")) return as("application/pdf", "pdf");
  if (starts(0xff, 0xd8, 0xff)) return as("image/jpeg", "jpg", "jpeg");
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return as("image/png", "png");
  if (latin(4, 8) === "ftyp" && HEIC.includes(latin(8, 12))) return as("image/heic", "heic", "heif");
  if (extension === "docx" || extension === "xlsx") {
    // The names of the parts are readable without unpacking the file.
    const parts = starts(0x50, 0x4b, 3, 4) ? latin(0) : "";
    const right = parts.includes("[Content_Types].xml") && parts.includes(extension === "docx" ? "word/" : "xl/");
    return right && !/vbaProject/i.test(parts) ? { name, type: DOWNLOAD } : null;
  }
  if (extension === "csv" || extension === "xml") {
    if (!bytes.length || bytes.includes(0)) return null;
    const text = new TextDecoder("utf-8").decode(bytes).trimStart(); // also drops the byte order mark
    if (WEB_PAGE.test(text) || text.startsWith("<") !== (extension === "xml")) return null;
    return { name, type: DOWNLOAD };
  }
  return null;
}
