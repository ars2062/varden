import { useParams, useSearchParams } from 'react-router';

export default function ProjectPage() {
  const { view } = useParams();
  const [searchParams] = useSearchParams();
  return (
    <>
      <h1>{searchParams.get('path')}</h1>
      <p>{view}</p>
    </>
  );
}
