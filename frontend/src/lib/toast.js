import { toast } from 'sonner';
import { describeError } from './errors.js';
import { tr } from '../i18n/index.js';

/** Toast for a failed action: human title + rule explanation + request id. */
export const toastError = (error) => {
  const info = describeError(error);
  toast.error(info.title, { description: `${info.message}${info.requestId ? ` (${tr('réf.')} ${info.requestId})` : ''}` });
};
