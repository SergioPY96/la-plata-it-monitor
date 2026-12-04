import {invoke} from './lab-bridge.js';
import {startAuthUi} from './lab-auth-ui.js';
import { initializeApp } from './desktop-app.js';
import { initializeInventory } from './inventory-app.js';

// El acceso al almacenamiento puede estar restringido por el perfil del WebView.
const storage = {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: key => window.localStorage.removeItem(key)
};
const config=await invoke('config');
 storage.setItem('la-plata-it-monitor.backend-url.v1',config.server);
 initializeApp({ document, storage });
const inventory=initializeInventory({ document, storage });
// El panel carga lecturas concedidas por el servidor; nunca activa monitoreo.
document.addEventListener('backend-config-changed',()=>{if(document.getElementById('devices').hidden)void inventory.load();});
void inventory.load();

startAuthUi();
