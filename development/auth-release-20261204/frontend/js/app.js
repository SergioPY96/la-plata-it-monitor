import { initializeApp } from './desktop-app.js';
import { initializeInventory } from './inventory-app.js';
import {getRuntimePolicy} from './runtime-policy.js';
import {invoke} from './persistent-auth-bridge.js';
import {startAuthUi} from './persistent-auth-ui.js';
import {initializeWorkspace} from './workspace-layout.js';

// El acceso al almacenamiento puede estar restringido por el perfil del WebView.
const storage = {
  getItem: key => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: key => window.localStorage.removeItem(key)
};
const authenticationLab=getRuntimePolicy().persistentClient;
if(authenticationLab){const config=await invoke('config');document.documentElement.classList.add('auth-lab','persistent-release');storage.setItem('la-plata-it-monitor.backend-url.v1',config.server);}
initializeApp({ document, storage });
const inventory=initializeInventory({ document, storage });
// El panel carga lecturas concedidas por el servidor; nunca activa monitoreo.
document.addEventListener('backend-config-changed',()=>{if(document.getElementById('devices').hidden)void inventory.load();});
void inventory.load();
if(authenticationLab){await startAuthUi();initializeWorkspace();}
