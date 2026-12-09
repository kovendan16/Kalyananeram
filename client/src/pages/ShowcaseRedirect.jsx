import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import api from '../lib/api';
import { EmptyState, PageLoader } from '../components/ui';

/** Opens a profile picked from the home page's "Recently joined" list (which never shows profile IDs publicly). */
export default function ShowcaseRedirect() {
  const { key } = useParams();
  const [state, setState] = useState({ code: null, failed: false });
  useEffect(() => {
    api
      .get(`/showcase/${key}`)
      .then((r) => setState({ code: r.data.code, failed: false }))
      .catch(() => setState({ code: null, failed: true }));
  }, [key]);
  if (state.code) return <Navigate to={`/profiles/${state.code}`} replace />;
  if (state.failed) {
    return <EmptyState title="Profile not available" body="This profile may have been hidden, or isn't one you can view." action={<Link className="font-medium text-maroon-700 hover:underline" to="/discover">Browse matches</Link>} />;
  }
  return <PageLoader label="Opening profile…" />;
}
