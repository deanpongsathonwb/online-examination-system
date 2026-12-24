import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { UI } from '../../constants';
import { segmentThaiText } from '../../utils/textWrap';

interface PrivacyNoticeModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyNoticeModal({ open, onClose }: PrivacyNoticeModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={UI.pdpa.modalTitle} maxWidthClass="max-w-xl">
      <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
        <p className="text-slate-600">{segmentThaiText(UI.pdpa.intro)}</p>

        <div className="space-y-1">
          <h3 className="font-semibold text-slate-900">{UI.pdpa.collectedTitle}</h3>
          <p className="text-slate-600">{segmentThaiText(UI.pdpa.collectedDesc)}</p>
        </div>

        <div className="space-y-1">
          <h3 className="font-semibold text-slate-900">{UI.pdpa.lawfulBasisTitle}</h3>
          <p className="text-slate-600">{segmentThaiText(UI.pdpa.lawfulBasisDesc)}</p>
        </div>

        <div className="space-y-1">
          <h3 className="font-semibold text-slate-900">{UI.pdpa.retentionTitle}</h3>
          <p className="text-slate-600">{segmentThaiText(UI.pdpa.retentionDesc)}</p>
        </div>

        <div className="space-y-1">
          <h3 className="font-semibold text-slate-900">{UI.pdpa.rightsTitle}</h3>
          <p className="text-slate-600">{segmentThaiText(UI.pdpa.rightsDesc)}</p>
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <Button type="button" variant="primary" onClick={onClose}>
            {UI.common.close}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
