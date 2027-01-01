import { useEffect } from 'react';

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} — TIDE` : 'TIDE — Premium Audio & Lifestyle Commerce';
  }, [title]);
}
