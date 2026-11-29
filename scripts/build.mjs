import {build} from 'esbuild';
import {mkdir,cp,writeFile} from 'node:fs/promises';
await mkdir('dist',{recursive:true});
await cp('public','dist',{recursive:true});
await cp('src/globals.css','dist/site.css');
await build({entryPoints:['src/main.jsx'],bundle:true,minify:true,outfile:'dist/site.js',define:{'process.env.NODE_ENV':'"production"'}});
await writeFile('dist/index.html','<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>WinConnect · Winchester internships</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/site.css"></head><body><div id="root"></div><script defer src="/site.js"></script></body></html>');
