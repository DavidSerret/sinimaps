/** Lector de CSV (RFC 4180): comillas, comas y saltos de linea dentro de un campo. */

export class CsvError extends Error {}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let i = 0

  const endField = () => {
    row.push(field)
    field = ''
  }
  const endRow = () => {
    endField()
    rows.push(row)
    row = []
  }

  while (i < text.length) {
    const char = text.charAt(i)
    if (quoted) {
      if (char !== '"') {
        field += char
      } else if (text.charAt(i + 1) === '"') {
        field += '"'
        i += 1
      } else {
        quoted = false
      }
    } else if (char === '"' && field === '') {
      quoted = true
    } else if (char === ',') {
      endField()
    } else if (char === '\n') {
      endRow()
    } else if (char !== '\r') {
      field += char
    }
    i += 1
  }

  // Unas comillas sin cerrar se tragan el resto del fichero: esta cortado.
  if (quoted) {
    throw new CsvError('Comillas sin cerrar')
  }
  if (field !== '' || row.length > 0) {
    endRow()
  }
  return rows
}
