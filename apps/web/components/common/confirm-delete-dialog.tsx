import { ConfirmDialog, type ConfirmDialogProps } from './confirm-dialog';

/** ใช้กับการลบทุกอย่าง (design-system ข้อ 5.4 #5) */
export const ConfirmDeleteDialog = (
  props: Omit<ConfirmDialogProps, 'confirmVariant' | 'loadingText'>,
) => <ConfirmDialog confirmVariant="danger" loadingText="กำลังลบ..." {...props} />;
