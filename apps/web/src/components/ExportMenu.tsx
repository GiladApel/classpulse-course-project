import { useEffect, useState } from 'react';
import { api, type Schemas } from '../lib/api';
import { Download, FileSpreadsheet, FileText, Sheet } from '../lib/icons';
import { useAction } from '../lib/useAction';
import { ErrorText, Menu, type MenuItem, useToast } from './ui';

type Format = Schemas['FeatureConfig']['exportFormats'][number];
type ExportRoute = '/sessions/{id}/export' | '/sessions/{id}/comments/export';

// The export formats depend on the server's setup (Google Sheets needs a service account); asked once per page load.
let formats: Promise<Format[]> | null = null;
const exportFormats = () =>
  (formats ??= api.get('/config').then(
    (c) => c.exportFormats,
    (e) => {
      console.error('/config', e);
      formats = null;
      return [];
    },
  ));

/** One "export" button with a menu of the formats the server offers. */
export default function ExportMenu({ route, sessionId, label = 'ייצוא' }: { route: ExportRoute; sessionId: string; label?: string }) {
  const [available, setAvailable] = useState<Format[]>([]);
  const { run, error } = useAction();
  const toast = useToast();

  useEffect(() => {
    exportFormats().then(setAvailable);
  }, []);

  const exportAs = (format: Format) =>
    run(async () => {
      const res = await api.download(route, { path: { id: sessionId }, query: { format } });
      if (res.url) {
        window.open(res.url, '_blank');
        toast.ok('הגיליון עודכן ב-Google Sheets');
      }
    });

  const items: MenuItem[] = [
    { label: 'Excel', icon: FileSpreadsheet, onSelect: () => exportAs('xlsx'), hidden: !available.includes('xlsx') },
    { label: 'CSV', icon: FileText, onSelect: () => exportAs('csv'), hidden: !available.includes('csv') },
    { label: 'Google Sheets', icon: Sheet, onSelect: () => exportAs('sheets'), hidden: !available.includes('sheets') },
  ];
  return (
    <>
      <Menu label={label} icon={Download} items={items} />
      <ErrorText>{error}</ErrorText>
    </>
  );
}
