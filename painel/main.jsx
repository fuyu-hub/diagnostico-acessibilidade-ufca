import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '../src/estilos/variables.css';
import './painel.css';
import './aparencia';
import Painel from './Painel';

createRoot(document.getElementById('root')).render(<StrictMode><Painel /></StrictMode>);
