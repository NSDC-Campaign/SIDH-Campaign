import { Component, ElementRef, afterRenderEffect, inject, input, output, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AccessService } from '../../core/services/access.service';

/** Longer lists take minutes, and the server makes them one at a time (LargeRows in ListExporter.cs). */
const LARGE_ROWS = 200_000;

/**
 * "Export to Excel" for a list. The file is made by the server with the filters of the list; this button asks for it,
 * warns before a very long one and saves it. Shown only to people who may download lists.
 */
@Component({
  selector: 'app-export-button',
  imports: [DecimalPipe],
  templateUrl: './export-button.html',
  styleUrl: './export-button.scss',
})
export class ExportButton {
  protected readonly access = inject(AccessService);

  /** Asks the server for the file, with the filters the list on screen was loaded with. */
  readonly request = input.required<() => Observable<HttpResponse<Blob>>>();
  /** Rows the file will have; null while that is not known. */
  readonly rows = input<number | null>(null);
  readonly disabled = input(false);
  /** What went wrong, in words for the page to show; null when a new export starts. */
  readonly failed = output<string | null>();

  protected readonly asking = signal(false);
  protected readonly running = signal(false);
  private readonly safeAnswer = viewChild<ElementRef<HTMLButtonElement>>('safeAnswer');

  constructor() {
    // The question opens with Cancel in focus, so Escape and Enter are both safe.
    afterRenderEffect(() => this.safeAnswer()?.nativeElement.focus());
  }

  protected start(): void {
    if (this.running()) return;
    if ((this.rows() ?? 0) > LARGE_ROWS) this.asking.set(true);
    else this.run();
  }

  protected run(): void {
    this.asking.set(false);
    this.running.set(true);
    this.failed.emit(null);
    this.request()().subscribe({
      next: (res) => {
        this.running.set(false);
        if (res.body) save(res.body, fileName(res) ?? 'export.xlsx');
      },
      error: async (err: HttpErrorResponse) => {
        this.running.set(false);
        this.failed.emit((await messageOf(err)) || 'The Excel file could not be made. Please try again.');
      },
    });
  }
}

function fileName(res: HttpResponse<Blob>): string | undefined {
  return /filename="?([^";]+)"?/i.exec(res.headers.get('content-disposition') ?? '')?.[1];
}

/** The answer was asked for as a file, so an error message arrives as one too. */
async function messageOf(err: HttpErrorResponse): Promise<string | undefined> {
  try {
    return err.error instanceof Blob ? JSON.parse(await err.error.text()).message : undefined;
  } catch {
    return undefined;
  }
}

function save(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // A very large file is still being read when click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
