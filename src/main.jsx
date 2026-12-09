import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';
import { useHashRoute } from './hooks.js';
import { db } from './db.js';
import { Week } from './views/Week.jsx';
import { Workout } from './views/Workout.jsx';
import { Settings } from './views/Settings.jsx';
import './styles.css';

// Ask the browser not to evict our data (granted automatically for home-screen apps on iOS).
navigator.storage?.persist?.().catch(() => {});

let updateSW = null;
function App() {
  const route = useHashRoute();
  const [needUpdate, setNeedUpdate] = useState(false);
  const [dbError, setDbError] = useState(null);
  useEffect(() => {
    updateSW = registerSW({ onNeedRefresh: () => setNeedUpdate(true) });
    db.open().catch((e) => setDbError(e.message));
  }, []);

  if (dbError) return <div class="pad"><h2>Storage error</h2><p>{dbError}</p><p>Your data has not been touched. Try closing and reopening the app.</p></div>;

  let view;
  if (route.startsWith('#/s/')) view = <Workout sessionId={route.slice(4)} />;
  else if (route === '#/settings') view = <Settings />;
  else view = <Week />;

  return (
    <>
      {needUpdate && (
        <div class="update-bar">
          New version available
          <button class="btn btn-small btn-primary" onClick={() => updateSW?.(true)}>Reload</button>
        </div>
      )}
      {view}
    </>
  );
}

render(<App />, document.getElementById('app'));
