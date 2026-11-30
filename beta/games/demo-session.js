// This recorder exists only for the lifetime of a public practice run.
export function practiceRecorder(){
  const began=performance.now(),result=Promise.withResolvers();
  return {state:{transportStale:false},elapsed:()=>performance.now()-began,
    sample:()=>true,control(){},finished:result.promise,
    finish(reason,ms,state){result.resolve({status:state.completed?'completed':'interrupted',reason,durationMs:ms,
      metrics:{valid:state.validCount,prescribed:state.goal}});}
  };
}
