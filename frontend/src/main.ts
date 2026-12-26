import { mount } from 'svelte';
import App from './App.svelte';
import './style.css';
import { locale } from './text';

document.documentElement.lang = locale;
const preview = new URLSearchParams(location.search).has('preview');
document.documentElement.classList.toggle('preview', preview);
mount(App, { target: document.getElementById('app')!, props: { preview } });
