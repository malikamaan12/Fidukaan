// A translation or a newer catalogue revision does not change what the customer submitted.
export function directRequestPayload(service,name,email,details,design,fileName,fileDigest) {
  const fields=[service,name.trim(),email.trim().toLowerCase(),details.trim(),design?.kind,
    design?.quoteScope,design?.scopeCode,design?.referenceCode,design?.timelineCode,
    design?.targetDate,fileName||'',fileDigest||''];
  return JSON.stringify(fields,(_key,value)=>value && typeof value==='object' && !Array.isArray(value)
    ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value);
}
