import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { getAuthToken } from './api';
import './index.css';

const root = ReactDOM.createRoot(document.getElementById('root')!);

// Fetch the local daemon token before mounting so WebSockets can authenticate immediately
getAuthToken()
  .catch(() => '')
  .finally(() =>
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    )
  );
