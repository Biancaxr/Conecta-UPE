import {createRoot} from 'react-dom/client';
import PresentationPage from './PresentationPage';
import './base.css';
const view=/^\/(?:academico\/)?dores\/?$/.test(window.location.pathname)?'pains':'home';
createRoot(document.getElementById('root')!).render(<PresentationPage view={view}/>);
