import { DataTable } from '../table';

export default function TableView({
  storageKey,
  viewKey,
  ...props
}) {
  return (
    <DataTable
      key={viewKey || storageKey}
      storageKey={storageKey}
      hideToolbar
      {...props}
    />
  );
}
