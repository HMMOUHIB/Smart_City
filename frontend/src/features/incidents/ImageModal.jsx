// Enlarged example photo. Radix Dialog: Escape and a click outside close it, focus is trapped and restored.
import { Dialog, DialogContent } from '../../components/ui/dialog.jsx';

export function ImageModal({ image, onClose }) {
  return (
    <Dialog open={!!image} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent title={image?.alt ?? ''} hideTitle className="max-w-3xl p-3">
        {image ? <img src={image.src} alt={image.alt} className="w-full rounded-md" /> : null}
      </DialogContent>
    </Dialog>
  );
}
