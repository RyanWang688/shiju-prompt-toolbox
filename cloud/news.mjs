import {ask} from './group.mjs';
// Chat only. Hot news is written by Gemini in scripts/news_editor.mjs, so it never spends this Worker's AI quota.
export default {
  fetch(request, env) {
    return new URL(request.url).pathname==='/ask'?ask(request,env):new Response(null,{status:404});
  }
};
