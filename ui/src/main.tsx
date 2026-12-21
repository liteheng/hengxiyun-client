import {createRoot} from 'react-dom/client';
import './client.css';
import './merged.css';
import {App} from './ClientApp';
createRoot(document.getElementById('root')!).render(<App/>);
