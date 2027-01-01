import '@fontsource-variable/manrope';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/style.css';
import { followUpdates } from './update';

followUpdates();

createRoot(document.getElementById('root')!).render(<App />);
