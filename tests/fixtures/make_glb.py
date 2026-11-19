import json,struct,pathlib
p=pathlib.Path('tests/fixtures/tetrahedron.glb')
verts=[0.,0.,0.,1.,0.,0.,0.,1.,0.,0.,0.,1.]
indices=[0,2,1,0,1,3,0,3,2,1,2,3]
bin=struct.pack('<12f12H',*verts,*indices)
doc={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],'meshes':[{'primitives':[{'attributes':{'POSITION':0},'indices':1}]}],'buffers':[{'byteLength':len(bin)}],'bufferViews':[{'buffer':0,'byteOffset':0,'byteLength':48,'target':34962},{'buffer':0,'byteOffset':48,'byteLength':24,'target':34963}],'accessors':[{'bufferView':0,'componentType':5126,'count':4,'type':'VEC3','min':[0,0,0],'max':[1,1,1]},{'bufferView':1,'componentType':5123,'count':12,'type':'SCALAR'}]}
j=json.dumps(doc,separators=(',',':')).encode();j+=b' '*((-len(j))%4);bin+=b'\0'*((-len(bin))%4)
p.write_bytes(struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(bin))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(bin),b'BIN\0')+bin)
