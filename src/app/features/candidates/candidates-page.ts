import { Component, signal } from '@angular/core';
import { PortalNav } from '../../shared/layout/portal-nav/portal-nav';
import { CandidatePicker } from '../../shared/candidate-picker/candidate-picker';

@Component({
  selector: 'app-candidates-page',
  imports: [PortalNav, CandidatePicker],
  templateUrl: './candidates-page.html',
  styleUrl: './candidates-page.scss',
})
export class CandidatesPage {
  protected readonly selected = signal<string[]>([]);
}
