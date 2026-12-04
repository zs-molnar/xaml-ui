import { AfterViewChecked, Component, ElementRef, EventEmitter, HostBinding, HostListener, Input, OnDestroy, Output, output, ViewChild } from "@angular/core";
import { FrameworkElementComponent } from "../FrameworkElement";
import { TextAlignment, TextWrapping, UpdateTrigger } from "../Common";
import { CommonModule } from "@angular/common";

@Component({
  selector: 'TextBox',
  imports: [CommonModule],
  template: `<input class="text-box" #input *ngIf="TextWrapping === 'NoWrap'" type="text" size="1" [disabled]="!IsEnabled" [value]="Text" (input)="onInput()" (keydown.enter)="onReturn()" (keydown.escape)="onEscape($event)" (blur)="onBlur()" [placeholder]="PlaceholderText" [style]="{'text-align': TextAlignment}"/>
  <textarea class="text-box" #input *ngIf="TextWrapping === 'Wrap'" [class.lines]="isSizedByLines" [rows]="isSizedByLines ? 1 : 2" [disabled]="!IsEnabled" [value]="Text" (input)="onInput()" (keydown.escape)="onEscape($event)" (blur)="onBlur()" [placeholder]="PlaceholderText" [style]="{'text-align': TextAlignment}"></textarea>`,
  styleUrl: 'TextBox.scss'
})
export class TextBoxComponent extends FrameworkElementComponent implements AfterViewChecked, OnDestroy {
  @Input() IsEnabled: boolean = true;
  @Input() PlaceholderText: string = '';
  @Input() IsPlaceholderEditable: boolean = false;
  @Input() TextAlignment?: TextAlignment = 'Left';
  @Input() TextWrapping: TextWrapping = 'NoWrap';
  @Input() UpdateTrigger: UpdateTrigger = 'PropertyChanged';
  @Input() Pattern?: string;
  @Input() MinLines?: number;
  @Input() MaxLines?: number;

  @ViewChild('input')
  private _input!: ElementRef<HTMLInputElement>;

  private _text = '';
  get Text() {
    return this._text;
  }
  @Input() set Text(value: string) {
    if (value == this._text) return;

    this._text = value;
    this._validatedValue = value;
    this.TextChange.emit(value);
  }
  @Output() TextChange = new EventEmitter<string>();

  private _validatedValue = '';
  protected onInput() {
    this.fitLines();
    //Validate input
    if (this.Pattern) {
      let element = this._input.nativeElement;
      let regex = new RegExp(this.Pattern);
      if (!element.value.match(regex)) {
        element.value = this._validatedValue;
        return;
      }

      this._validatedValue = element.value;
    }

    if (this.UpdateTrigger == 'PropertyChanged') this.update();
  }

  protected onBlur() {

    if (this.IsPlaceholderEditable && this.PlaceholderText && this._input.nativeElement.value === this.PlaceholderText) {
      this._input.nativeElement.value = '';
      this.update();
    }

    if (this.UpdateTrigger == 'LostFocus') this.update();
  }

  protected onReturn() {
    //Enter commits the current value (like losing focus), regardless of UpdateTrigger — so e.g. a
    //LostFocus field applies on Enter without having to blur first. Multiline (textarea) keeps Enter as
    //a newline, so it isn't wired there.
    this.update();
  }

  // Discards typed, not yet committed text
  protected onEscape(event: Event) {
    const input = this._input.nativeElement;
    if (input.value === this._text) return;

    event.preventDefault();
    event.stopPropagation();
    input.value = this._text;
    this._validatedValue = this._text;
    input.select();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  protected get isSizedByLines() {
    return this.TextWrapping === 'Wrap' && (this.MinLines != null || this.MaxLines != null);
  }

  //What the text area was last fitted to, so a check that changed none of it does no layout.
  private _fittedArea?: HTMLTextAreaElement;
  private _fittedState = '';
  private _fittedWidth = 0;
  //Refits when the width changes: a narrower box wraps the text onto more lines.
  private _resizeObserver?: ResizeObserver;

  ngAfterViewChecked() {
    this.fitLines();
  }

  ngOnDestroy() {
    this._resizeObserver?.disconnect();
  }

  private fitLines(isForced = false) {
    const area = this._input?.nativeElement as HTMLElement | undefined;
    if (!(area instanceof HTMLTextAreaElement)) return;
    if (!this.isSizedByLines) {
      if (area === this._fittedArea) {
        area.style.height = area.style.minHeight = area.style.maxHeight = area.style.overflowY = '';
        this._fittedArea = undefined;
      }
      return;
    }
    const state = `${this.MinLines}|${this.MaxLines}|${area.value}`;
    if (!isForced && area === this._fittedArea && state === this._fittedState) return;
    if (area !== this._fittedArea) {
      this._resizeObserver ??= new ResizeObserver(entries => {
        const width = entries[entries.length - 1].contentRect.width;
        if (width === this._fittedWidth) return;
        this._fittedWidth = width;
        this.fitLines(true);
      });
      if (this._fittedArea) this._resizeObserver.unobserve(this._fittedArea);
      this._resizeObserver.observe(area);
    }
    this._fittedArea = area;
    this._fittedState = state;

    //One line: as high as the line, the other lines scrolled out of view (no scrollbar, it would not fit).
    if (this.MaxLines != null && this.MaxLines <= 1) {
      area.style.minHeight = area.style.maxHeight = '';
      area.style.height = '1lh';
      area.style.overflowY = 'hidden';
      return;
    }
    area.style.minHeight = `${Math.max(1, this.MinLines ?? 1)}lh`;
    area.style.maxHeight = this.MaxLines != null ? `${this.MaxLines}lh` : '';
    //Shrink first, or scrollHeight would never report less than the current height.
    area.style.height = 'auto';
    //scrollHeight is a whole number of pixels, the lines fractions of one. Rounded down, the box is short by a
    //fraction, and the caret's line, scrolled into view, moves the text up by it: one pixel spare, and back to
    //the top while the text fits.
    area.style.height = `${area.scrollHeight + 1}px`;
    const isOverflowing = area.scrollHeight > area.clientHeight;
    area.style.overflowY = isOverflowing ? 'auto' : 'hidden';
    if (!isOverflowing) area.scrollTop = 0;
  }

  protected update() {
    this.Text = this._input.nativeElement.value;
  }

  @HostBinding('class.disabled')
  private get disabled() {
    return !this.IsEnabled;
  }

  @HostListener('click', [])
  private onClick() {
    this._input.nativeElement.focus();
  }

  @HostListener('contextmenu', ['$event'])
  private onContextMenu(event: Event) {
    event.stopPropagation();
  }

  Focus() {
    setTimeout(() => {
      this._input.nativeElement.focus();
    }, 0);
  }

  @HostListener('focusin', [])
  private onFocusIn() {
    if (this.IsPlaceholderEditable && this.PlaceholderText && this.Text === '') {
      this._input.nativeElement.value = this.PlaceholderText;
      this.update();
    }
  }
}