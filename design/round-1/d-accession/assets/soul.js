/**
 * Soul - Bioluminescent WebGL Particle System
 * ACCESSION Design System
 */

(function() {
  'use strict';
  
  const canvas = document.getElementById('soul-canvas');
  if (!canvas) return;
  
  // Check for reduced motion preference
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  
  // Get WebGL2 context (fallback to WebGL1)
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) {
    console.log('WebGL not available, using CSS fallback');
    useCSSFallback();
    return;
  }
  
  const isWebGL2 = gl instanceof WebGL2RenderingContext;
  
  // Shader sources
  const vertexShaderSource = `#version 300 es
    in vec2 a_position;
    in float a_size;
    in float a_phase;
    in float a_brightness;
    
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform float u_mouseInfluence;
    
    out float v_brightness;
    out float v_phase;
    out vec2 v_position;
    
    void main() {
      vec2 pos = a_position;
      
      // Organic drift
      float drift = sin(u_time * 0.3 + a_phase) * 0.02;
      float drift2 = cos(u_time * 0.2 + a_phase * 1.3) * 0.015;
      pos.x += drift;
      pos.y += drift2;
      
      // Mouse influence - gentle attraction/repulsion
      vec2 toMouse = u_mouse - pos;
      float mouseDist = length(toMouse);
      if (mouseDist < 0.3 && u_mouseInfluence > 0.0) {
        float influence = smoothstep(0.3, 0.0, mouseDist) * u_mouseInfluence * 0.05;
        // Repulsion when very close, attraction when far
        float direction = mouseDist < 0.1 ? -1.0 : 0.3;
        pos += normalize(toMouse) * influence * direction;
      }
      
      // Convert to clip space
      vec2 clipSpace = pos * 2.0 - 1.0;
      gl_Position = vec4(clipSpace * vec2(1, -1), 0, 1);
      gl_PointSize = a_size * (1.0 + sin(u_time * 2.0 + a_phase) * 0.2);
      
      v_brightness = a_brightness;
      v_phase = a_phase;
      v_position = pos;
    }
  `;
  
  const fragmentShaderSource = `#version 300 es
    precision highp float;
    
    in float v_brightness;
    in float v_phase;
    in vec2 v_position;
    
    uniform float u_time;
    
    out vec4 outColor;
    
    void main() {
      // Circular point with soft edge
      vec2 center = gl_PointCoord - 0.5;
      float dist = length(center);
      if (dist > 0.5) discard;
      
      // Pulsing brightness
      float pulse = sin(u_time * 1.5 + v_phase) * 0.3 + 0.7;
      float alpha = smoothstep(0.5, 0.0, dist) * v_brightness * pulse;
      
      // Color gradient from teal to cyan
      vec3 color1 = vec3(0.31, 0.82, 0.77); // Teal
      vec3 color2 = vec3(0.22, 0.74, 0.97); // Cyan
      
      // Mix based on position and phase
      float colorMix = sin(v_phase + u_time * 0.5) * 0.5 + 0.5;
      vec3 color = mix(color1, color2, colorMix);
      
      // Inner glow
      float innerGlow = exp(-dist * 4.0) * 0.5;
      color += vec3(innerGlow);
      
      outColor = vec4(color, alpha * 0.8);
    }
  `;
  
  // WebGL1 fallback shaders
  const vertexShaderSource1 = `
    attribute vec2 a_position;
    attribute float a_size;
    attribute float a_phase;
    attribute float a_brightness;
    
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform float u_mouseInfluence;
    
    varying float v_brightness;
    varying float v_phase;
    varying vec2 v_position;
    
    void main() {
      vec2 pos = a_position;
      
      float drift = sin(u_time * 0.3 + a_phase) * 0.02;
      float drift2 = cos(u_time * 0.2 + a_phase * 1.3) * 0.015;
      pos.x += drift;
      pos.y += drift2;
      
      vec2 toMouse = u_mouse - pos;
      float mouseDist = length(toMouse);
      if (mouseDist < 0.3 && u_mouseInfluence > 0.0) {
        float influence = smoothstep(0.3, 0.0, mouseDist) * u_mouseInfluence * 0.05;
        float direction = mouseDist < 0.1 ? -1.0 : 0.3;
        pos += normalize(toMouse) * influence * direction;
      }
      
      vec2 clipSpace = pos * 2.0 - 1.0;
      gl_Position = vec4(clipSpace * vec2(1, -1), 0, 1);
      gl_PointSize = a_size * (1.0 + sin(u_time * 2.0 + a_phase) * 0.2);
      
      v_brightness = a_brightness;
      v_phase = a_phase;
      v_position = pos;
    }
  `;
  
  const fragmentShaderSource1 = `
    precision highp float;
    
    varying float v_brightness;
    varying float v_phase;
    varying vec2 v_position;
    
    uniform float u_time;
    
    void main() {
      vec2 center = gl_PointCoord - 0.5;
      float dist = length(center);
      if (dist > 0.5) discard;
      
      float pulse = sin(u_time * 1.5 + v_phase) * 0.3 + 0.7;
      float alpha = smoothstep(0.5, 0.0, dist) * v_brightness * pulse;
      
      vec3 color1 = vec3(0.31, 0.82, 0.77);
      vec3 color2 = vec3(0.22, 0.74, 0.97);
      
      float colorMix = sin(v_phase + u_time * 0.5) * 0.5 + 0.5;
      vec3 color = mix(color1, color2, colorMix);
      
      float innerGlow = exp(-dist * 4.0) * 0.5;
      color += vec3(innerGlow);
      
      gl_FragColor = vec4(color, alpha * 0.8);
    }
  `;
  
  // Compile shader
  function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }
  
  // Create program
  function createProgram(gl, vertexShader, fragmentShader) {
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(program));
      return null;
    }
    return program;
  }
  
  // Initialize shaders
  const vs = createShader(gl, gl.VERTEX_SHADER, isWebGL2 ? vertexShaderSource : vertexShaderSource1);
  const fs = createShader(gl, gl.FRAGMENT_SHADER, isWebGL2 ? fragmentShaderSource : fragmentShaderSource1);
  const program = createProgram(gl, vs, fs);
  
  if (!program) {
    useCSSFallback();
    return;
  }
  
  // Get attribute and uniform locations
  const positionLoc = gl.getAttribLocation(program, 'a_position');
  const sizeLoc = gl.getAttribLocation(program, 'a_size');
  const phaseLoc = gl.getAttribLocation(program, 'a_phase');
  const brightnessLoc = gl.getAttribLocation(program, 'a_brightness');
  
  const resolutionLoc = gl.getUniformLocation(program, 'u_resolution');
  const timeLoc = gl.getUniformLocation(program, 'u_time');
  const mouseLoc = gl.getUniformLocation(program, 'u_mouse');
  const mouseInfluenceLoc = gl.getUniformLocation(program, 'u_mouseInfluence');
  
  // Generate particles in organic shape
  const particleCount = prefersReducedMotion ? 100 : 300;
  const positions = [];
  const sizes = [];
  const phases = [];
  const brightnesses = [];
  
  for (let i = 0; i < particleCount; i++) {
    // Create a jellyfish-like shape
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.pow(Math.random(), 0.5) * 0.15;
    const x = 0.5 + Math.cos(angle) * radius;
    const y = 0.5 + Math.sin(angle) * radius * 1.3;
    
    positions.push(x, y);
    sizes.push(3 + Math.random() * 8);
    phases.push(Math.random() * Math.PI * 2);
    brightnesses.push(0.3 + Math.random() * 0.7);
  }
  
  // Add trailing particles (tentacles)
  const tentacleCount = prefersReducedMotion ? 30 : 80;
  for (let i = 0; i < tentacleCount; i++) {
    const angle = Math.PI * 0.3 + Math.random() * Math.PI * 0.4; // Lower hemisphere
    const radius = 0.08 + Math.random() * 0.12;
    const x = 0.5 + Math.cos(angle) * radius;
    const y = 0.5 + Math.sin(angle) * radius * 0.5 - 0.05;
    
    positions.push(x, y);
    sizes.push(1 + Math.random() * 3);
    phases.push(Math.random() * Math.PI * 2 + i * 0.1);
    brightnesses.push(0.2 + Math.random() * 0.5);
  }
  
  // Create buffers
  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
  
  const sizeBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sizeBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sizes), gl.STATIC_DRAW);
  
  const phaseBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, phaseBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(phases), gl.STATIC_DRAW);
  
  const brightnessBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, brightnessBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(brightnesses), gl.STATIC_DRAW);
  
  // VAO for WebGL2
  let vao = null;
  if (isWebGL2) {
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, sizeBuffer);
    gl.enableVertexAttribArray(sizeLoc);
    gl.vertexAttribPointer(sizeLoc, 1, gl.FLOAT, false, 0, 0);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, phaseBuffer);
    gl.enableVertexAttribArray(phaseLoc);
    gl.vertexAttribPointer(phaseLoc, 1, gl.FLOAT, false, 0, 0);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, brightnessBuffer);
    gl.enableVertexAttribArray(brightnessLoc);
    gl.vertexAttribPointer(brightnessLoc, 1, gl.FLOAT, false, 0, 0);
  }
  
  // Mouse tracking
  let mouseX = 0.5;
  let mouseY = 0.5;
  let mouseInfluence = 0;
  
  document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX / window.innerWidth;
    mouseY = e.clientY / window.innerHeight;
    mouseInfluence = 1;
  });
  
  document.addEventListener('mouseleave', () => {
    mouseInfluence = 0;
  });
  
  // Demo mode cursor sweep
  let demoMode = window.location.search.includes('demo=1');
  let demoStartTime = null;
  
  if (demoMode) {
    demoStartTime = performance.now();
  }
  
  // Animation loop
  let startTime = performance.now();
  let animationId = null;
  let isVisible = true;
  
  // Pause when tab is hidden
  document.addEventListener('visibilitychange', () => {
    isVisible = !document.hidden;
    if (isVisible && !animationId) {
      animationId = requestAnimationFrame(render);
    }
  });
  
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  
  resize();
  window.addEventListener('resize', resize);
  
  function render(now) {
    if (!isVisible) {
      animationId = null;
      return;
    }
    
    const time = (now - startTime) / 1000;
    
    // Demo mode cursor sweep
    if (demoMode && demoStartTime !== null) {
      const demoTime = (now - demoStartTime) / 1000;
      if (demoTime < 3) {
        mouseX = 0.3 + Math.sin(demoTime * 0.8) * 0.2;
        mouseY = 0.5 + Math.cos(demoTime * 0.5) * 0.1;
        mouseInfluence = 1;
      } else {
        mouseInfluence *= 0.95;
      }
    }
    
    // Fade mouse influence
    mouseInfluence *= 0.98;
    
    gl.clearColor(0.039, 0.043, 0.059, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    
    gl.useProgram(program);
    
    // Set uniforms
    gl.uniform2f(resolutionLoc, canvas.width, canvas.height);
    gl.uniform1f(timeLoc, time);
    gl.uniform2f(mouseLoc, mouseX, mouseY);
    gl.uniform1f(mouseInfluenceLoc, mouseInfluence);
    
    // WebGL1 needs to bind buffers each time
    if (!isWebGL2) {
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(positionLoc);
      gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);
      
      gl.bindBuffer(gl.ARRAY_BUFFER, sizeBuffer);
      gl.enableVertexAttribArray(sizeLoc);
      gl.vertexAttribPointer(sizeLoc, 1, gl.FLOAT, false, 0, 0);
      
      gl.bindBuffer(gl.ARRAY_BUFFER, phaseBuffer);
      gl.enableVertexAttribArray(phaseLoc);
      gl.vertexAttribPointer(phaseLoc, 1, gl.FLOAT, false, 0, 0);
      
      gl.bindBuffer(gl.ARRAY_BUFFER, brightnessBuffer);
      gl.enableVertexAttribArray(brightnessLoc);
      gl.vertexAttribPointer(brightnessLoc, 1, gl.FLOAT, false, 0, 0);
    } else {
      gl.bindVertexArray(vao);
    }
    
    gl.drawArrays(gl.POINTS, 0, positions.length / 2);
    
    animationId = requestAnimationFrame(render);
  }
  
  animationId = requestAnimationFrame(render);
  
  // CSS fallback
  function useCSSFallback() {
    canvas.style.display = 'none';
    
    const fallback = document.createElement('div');
    fallback.id = 'soul-fallback';
    fallback.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      width: 200px;
      height: 200px;
      transform: translate(-50%, -50%);
      background: radial-gradient(ellipse at center, 
        rgba(79, 209, 197, 0.4) 0%, 
        rgba(79, 209, 197, 0.2) 30%, 
        rgba(79, 209, 197, 0) 70%);
      filter: blur(20px);
      pointer-events: none;
      z-index: 0;
    `;
    document.body.appendChild(fallback);
  }
  
})();
