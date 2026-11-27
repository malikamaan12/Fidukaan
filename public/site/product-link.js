const sharedProduct=document.querySelector('a[data-shared-product]');
if(sharedProduct && sharedProduct.origin===location.origin)location.replace(sharedProduct.href);
