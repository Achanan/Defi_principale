export const NOISE = /* glsl */`
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p,int n){ float s=0.,a=.5; for(int i=0;i<6;i++){ if(i>=n)break; s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }
`;

export const STARS = /* glsl */`
vec3 starField(vec3 d){ vec3 c=vec3(0.);
  for(int i=0;i<3;i++){ float s=55.+float(i)*70.; vec3 q=d*s,ip=floor(q),h=h33(ip+float(i)*17.),f=fract(q)-.5-(h-.5)*.6;
    float m=smoothstep(.16,.0,length(f))*step(.955,h.x); c+=m*mix(vec3(1.,.82,.62),vec3(.72,.86,1.),h.y)*(.25+h.z*1.5); }
  return c; }
`;
