import {ask} from './group.mjs';
// Chat only. Hot news is committed by the user's own Gemini task, so it never spends this Worker's AI quota.
export default {
  fetch(request, env) {
    return new URL(request.url).pathname==='/ask'?ask(request,env):new Response(null,{status:404});
  }
};
