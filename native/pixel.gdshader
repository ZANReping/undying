shader_type canvas_item;
render_mode unshaded;

uniform float grid_long = 627.0;
varying vec4 tint_modulate;
void vertex() {
 tint_modulate = COLOR;
}

// Reproduce the optional grain on a stable grid. Animate only the scene,
// so a stationary patch never shimmers as it did with temporal dither.
void fragment() {
 vec2 grid = max(vec2(1.0), round(grid_long * min(TEXTURE_PIXEL_SIZE.x, TEXTURE_PIXEL_SIZE.y) / TEXTURE_PIXEL_SIZE));
 vec2 cell = floor(UV * grid);
 vec2 center = (cell + vec2(0.5)) / grid;
 vec4 sampled = mix(texture(TEXTURE, center), texture(TEXTURE, UV), 0.46);
 vec2 wrapped = mod(cell, 128.0);
 float a = fract(52.982 * fract(dot(wrapped, vec2(0.06711,0.00584)))) - 0.5;
 vec3 tint = mix(vec3(0.141,0.082,0.169),vec3(0.933,0.894,0.878),step(0.0,a));
 sampled.rgb = mix(sampled.rgb,tint,abs(a) * 0.102);
 COLOR = sampled * tint_modulate;
}
