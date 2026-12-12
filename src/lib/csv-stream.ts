/**
 * Reads CSV a piece at a time, for files too large to hold in memory. Handles quoted fields,
 * doubled quotes, and line breaks inside quotes. Feed it text as it arrives; it returns the rows
 * completed so far. Call end() for a last row without a line break.
 */
export class CsvReader {
  private field = "";
  private row: string[] = [];
  private quoted = false;
  /** A quote was just seen inside a quoted field: the next character decides what it meant */
  private quotePending = false;
  private started = false;

  feed(text: string): string[][] {
    const rows: string[][] = [];
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (!this.started) {
        this.started = true;
        if (ch === "﻿") continue; // byte-order mark at the start of the file
      }
      if (this.quoted) {
        if (this.quotePending) {
          this.quotePending = false;
          if (ch === '"') {
            this.field += '"';
            continue;
          }
          this.quoted = false; // the quote closed the field; handle ch as a normal character
        } else if (ch === '"') {
          this.quotePending = true;
          continue;
        } else {
          this.field += ch;
          continue;
        }
      }
      if (ch === '"' && this.field === "") this.quoted = true;
      else if (ch === ",") {
        this.row.push(this.field);
        this.field = "";
      } else if (ch === "\n") {
        this.row.push(this.field.endsWith("\r") ? this.field.slice(0, -1) : this.field);
        this.field = "";
        rows.push(this.row);
        this.row = [];
      } else this.field += ch;
    }
    return rows;
  }

  end(): string[][] {
    if (this.field === "" && this.row.length === 0) return [];
    this.row.push(this.field);
    const last = this.row;
    this.field = "";
    this.row = [];
    return [last];
  }
}
