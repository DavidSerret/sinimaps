/**
 * Lectura de los ficheros de un ZIP, que es como Takeout entrega la exportacion.
 *
 * Se lee solo el indice y luego las entradas que hagan falta, sin cargar el
 * resto: una exportacion completa de Google puede pesar gigas. La descompresion
 * la hace el navegador, asi que no hace falta una dependencia.
 */

export class ZipError extends Error {}

export interface ZipEntry {
  path: string
  /** Tamano descomprimido, en bytes. */
  size: number
  read: () => Promise<Uint8Array<ArrayBuffer>>
}

const END_OF_DIRECTORY = 0x06054b50
const DIRECTORY_ENTRY = 0x02014b50
const LOCAL_HEADER = 0x04034b50

/** El final del indice, con su comentario de longitud maxima. */
const MAX_TAIL = 22 + 0xffff

/** Marca de que el valor real esta en las extensiones ZIP64. */
const ZIP64 = 0xffffffff

async function view(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer())
}

export async function isZip(file: Blob): Promise<boolean> {
  if (file.size < 22) {
    return false
  }
  const signature = (await view(file, 0, 4)).getUint32(0, true)
  return signature === LOCAL_HEADER || signature === END_OF_DIRECTORY
}

export async function readZip(file: Blob): Promise<ZipEntry[]> {
  try {
    return await readDirectory(file)
  } catch (error) {
    // Leer fuera de rango es la forma en que se nota un ZIP cortado.
    throw error instanceof ZipError ? error : new ZipError('ZIP dañado', { cause: error })
  }
}

async function readDirectory(file: Blob): Promise<ZipEntry[]> {
  const tailStart = Math.max(0, file.size - MAX_TAIL)
  const tail = await view(file, tailStart, file.size)
  let end = tail.byteLength - 22
  while (end >= 0 && tail.getUint32(end, true) !== END_OF_DIRECTORY) {
    end -= 1
  }
  if (end < 0) {
    throw new ZipError('ZIP sin índice')
  }

  const count = tail.getUint16(end + 10, true)
  const length = tail.getUint32(end + 12, true)
  const offset = tail.getUint32(end + 16, true)
  if (offset === ZIP64 || count === 0xffff) {
    throw new ZipError('ZIP64')
  }

  const directory = await view(file, offset, offset + length)
  const decoder = new TextDecoder()
  const entries: ZipEntry[] = []
  let at = 0

  for (let index = 0; index < count; index += 1) {
    if (directory.getUint32(at, true) !== DIRECTORY_ENTRY) {
      throw new ZipError('Índice dañado')
    }
    const method = directory.getUint16(at + 10, true)
    const compressed = directory.getUint32(at + 20, true)
    const size = directory.getUint32(at + 24, true)
    const nameLength = directory.getUint16(at + 28, true)
    const extras = directory.getUint16(at + 30, true) + directory.getUint16(at + 32, true)
    const header = directory.getUint32(at + 42, true)
    const path = decoder.decode(new Uint8Array(directory.buffer, at + 46, nameLength))

    entries.push({
      path,
      size,
      read: () => readEntry(file, { method, compressed, size, header }),
    })
    at += 46 + nameLength + extras
  }

  return entries
}

async function readEntry(
  file: Blob,
  {
    method,
    compressed,
    size,
    header,
  }: { method: number; compressed: number; size: number; header: number },
): Promise<Uint8Array<ArrayBuffer>> {
  try {
    // El nombre y los extras de la cabecera local pueden medir distinto.
    const local = await view(file, header, header + 30)
    if (local.getUint32(0, true) !== LOCAL_HEADER) {
      throw new ZipError('Entrada dañada')
    }
    const start = header + 30 + local.getUint16(26, true) + local.getUint16(28, true)
    const raw = await file.slice(start, start + compressed).arrayBuffer()

    if (method !== 0 && method !== 8) {
      throw new ZipError('Compresión no admitida')
    }
    const bytes =
      method === 0
        ? new Uint8Array(raw)
        : new Uint8Array(
            await new Response(
              new Response(raw).body?.pipeThrough(new DecompressionStream('deflate-raw')),
            ).arrayBuffer(),
          )
    if (bytes.byteLength !== size) {
      throw new ZipError('Entrada incompleta')
    }
    return bytes
  } catch (error) {
    throw error instanceof ZipError ? error : new ZipError('Entrada dañada', { cause: error })
  }
}
