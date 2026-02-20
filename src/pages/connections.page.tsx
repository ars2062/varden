import { ConnectionForm, ConnectionList } from '@/components/pages/connections';

export default function ConnectionsPage() {
  return (
    <>
      <h1>GitLab instances</h1>
      <ConnectionList />
      <hr />
      <ConnectionForm />
    </>
  );
}
