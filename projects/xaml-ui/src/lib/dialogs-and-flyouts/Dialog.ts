import { Overlay, OverlayConfig } from "@angular/cdk/overlay";
import { ChangeDetectorRef, Component, ContentChild, EmbeddedViewRef, EventEmitter, Output, Renderer2, TemplateRef, ViewChild, ViewContainerRef } from "@angular/core";
import { resume_after, resume_on_event } from "../Common";
import { TemplatePortal } from "@angular/cdk/portal";
import { DialogPresenter } from "../primitives/DialogPresenter";

@Component({
  template: ''
})
export abstract class Dialog {
  @Output() Closed = new EventEmitter();

  @ViewChild('template') private _template!: TemplateRef<any>;

  private _overlay!: Overlay;
  private _viewContainerRef!: ViewContainerRef;
  private _changeDetector!: ChangeDetectorRef;
  @ViewChild('xaml-dialog-presenter') private _dialogPresenter?: DialogPresenter;

  IsBackdropDismissEnabled = false;

  static Create<T extends Dialog>(type: { new(...args: any[]): T }, container: ViewContainerRef): T {
    let component = container.createComponent(type);
    component.instance._overlay = container.injector.get(Overlay);
    component.instance._viewContainerRef = container.injector.get(ViewContainerRef);
    component.instance._changeDetector = component.changeDetectorRef;
    component.instance.Closed.subscribe(() => component.destroy());
    return component.instance;
  }

  async ShowAsync(): Promise<any> {
    //Wait for a layout cycle to ensure templates etc. are ready
    await resume_after(0);

    //Create overlay
    let positionStrategy = this._overlay
      .position()
      .global()
      .centerHorizontally()
      .centerVertically();

    let config = new OverlayConfig({
      hasBackdrop: true,
      panelClass: 'xaml-overlay-pane',
      positionStrategy: positionStrategy,
      backdropClass: ['xaml-dialog-overlay-backdrop', 'xaml-themed']
    });

    let overlayRef = this._overlay.create(config);

    //Attach template
    let templatePortal = new TemplatePortal(
      this._template,
      this._viewContainerRef
    );

    let view: EmbeddedViewRef<any> = overlayRef.attach(templatePortal);

    //Wait for UI to instantiate
    await resume_after(0);

    //The dialog and its content live in the container it was created in, and are checked only when that is: a
    //host that is not checked now (an OnPush view) would leave the presenter query unset, and the dialog would
    //never fade in. So the dialog checks itself here, and its content whenever it changes it below.
    this._changeDetector.detectChanges();

    //Disable backdrop menu
    let renderer = this._viewContainerRef.injector.get(Renderer2);
    let backdropContextMenuSubscription = renderer.listen(overlayRef.backdropElement, 'contextmenu', p => p.preventDefault());

    //Backdrop dismiss
    if(this.IsBackdropDismissEnabled) overlayRef.backdropClick().subscribe(() => this.Hide());

    //Fade-in
    if (this._dialogPresenter) {
      this._dialogPresenter.IsVisible = true;
      view.detectChanges();
    }

    //Wait for close
    await resume_on_event(this.Closed);

    //Fade-out
    if (this._dialogPresenter) {
      this._dialogPresenter.IsVisible = false;
      view.detectChanges();
      await resume_after(DialogPresenter.TransitionDuration);
    }

    //Cleanup
    backdropContextMenuSubscription();
    overlayRef.detach();
  }

  Hide() {
    this.Closed.emit();
  }
}