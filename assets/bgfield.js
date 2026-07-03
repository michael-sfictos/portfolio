(function (global) {
  'use strict';

  function initBgField(canvasId) {
    var canvas = document.getElementById(canvasId);
    if (!canvas || canvas.dataset.on) return;
    canvas.dataset.on = '1';

    var gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');

    if (gl) {
      webglPrism(canvas, gl);
    } else {
      domFallback(canvas);
    }
  }

  function webglPrism(canvas, gl) {
    var vsSource = [
      'attribute vec2 position;',
      'void main() {',
      '  gl_Position = vec4(position, 0.0, 1.0);',
      '}'
    ].join('\n');

    var fsSource = [
      'precision highp float;',
      'uniform float u_time;',
      'uniform vec2 u_resolution;',
      '',
      'vec4 tanh4(vec4 x){',
      '  vec4 e2x = exp(2.0 * x);',
      '  return (e2x - 1.0) / (e2x + 1.0);',
      '}',
      '',
      'float rand(vec2 co){',
      '  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453123);',
      '}',
      '',
      'float sdOctaAnisoInv(vec3 p){',
      '  vec3 q = vec3(abs(p.x) * 0.363636, abs(p.y) * 0.285714, abs(p.z) * 0.363636);',
      '  float m = q.x + q.y + q.z - 1.0;',
      '  return m * 2.75 * 0.5773502691896258;',
      '}',
      '',
      'float sdPyramidUpInv(vec3 p){',
      '  float oct = sdOctaAnisoInv(p);',
      '  float halfSpace = -p.y;',
      '  return max(oct, halfSpace);',
      '}',
      '',
      'mat3 hueRotation(float a){',
      '  float c = cos(a), s = sin(a);',
      '  mat3 W = mat3(',
      '    0.299, 0.587, 0.114,',
      '    0.299, 0.587, 0.114,',
      '    0.299, 0.587, 0.114',
      '  );',
      '  mat3 U = mat3(',
      '     0.701, -0.587, -0.114,',
      '    -0.299,  0.413, -0.114,',
      '    -0.300, -0.588,  0.886',
      '  );',
      '  mat3 V = mat3(',
      '     0.168, -0.331,  0.500,',
      '     0.328,  0.035, -0.500,',
      '    -0.497,  0.296,  0.201',
      '  );',
      '  return W + U * c + V * s;',
      '}',
      '',
      'void main() {',
      '  float uPxScale = 1.0 / (u_resolution.y * 0.36);',
      '  vec2 f = (gl_FragCoord.xy - 0.5 * u_resolution.xy) * uPxScale;',
      '',
      '  float z = 5.0;',
      '  float d = 0.0;',
      '  vec3 p;',
      '  vec4 o = vec4(0.0);',
      '',
      '  float t = u_time * 0.5;',
      '  float c0 = cos(t);',
      '  float c1 = cos(t + 33.0);',
      '  float c2 = cos(t + 11.0);',
      '  mat2 wob = mat2(c0, c1, c2, c0);',
      '',
      '  float yaw = t * 0.3;',
      '  float pitch = sin(t * 0.4) * 0.6;',
      '  float roll = sin(t * 0.2) * 0.5;',
      '  float cy = cos(yaw), sy = sin(yaw);',
      '  float cx = cos(pitch), sx = sin(pitch);',
      '  float cz = cos(roll), sz = sin(roll);',
      '',
      '  mat3 uRot = mat3(',
      '    cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz,',
      '    -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz,',
      '    sy * cx, -sx, cy * cx',
      '  );',
      '',
      '  for (int i = 0; i < 100; i++) {',
      '    p = vec3(f, z);',
      '    p.xz = p.xz * wob;',
      '    p = uRot * p;',
      '    vec3 q = p;',
      '    q.y += 0.875;',
      '    d = 0.1 + 0.2 * abs(sdPyramidUpInv(q));',
      '    z -= d;',
      '    o += (sin((p.y + z) * 1.0 + vec4(0.0, 1.0, 2.0, 3.0)) + 1.0) / d;',
      '  }',
      '',
      '  o = tanh4(o * o * 1.0 / 1e5);',
      '',
      '  vec3 col = o.rgb;',
      '  float n = rand(gl_FragCoord.xy + vec2(u_time));',
      '  col += (n - 0.5) * 0.5;',
      '  col = clamp(col, 0.0, 1.0);',
      '',
      '  float L = dot(col, vec3(0.2126, 0.7152, 0.0722));',
      '  col = clamp(mix(vec3(L), col, 1.5), 0.0, 1.0);',
      '',
      '  col = clamp(hueRotation(0.3) * col, 0.0, 1.0);',
      '',
      '  gl_FragColor = vec4(col, o.a);',
      '}'
    ].join('\n');

    function compileShader(type, source) {
      var shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    var vertexShader = compileShader(gl.VERTEX_SHADER, vsSource);
    var fragmentShader = compileShader(gl.FRAGMENT_SHADER, fsSource);
    if (!vertexShader || !fragmentShader) return;

    var program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    var positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1.0, -1.0, 1.0, -1.0, -1.0, 1.0,
      -1.0, 1.0, 1.0, -1.0, 1.0, 1.0
    ]), gl.STATIC_DRAW);

    var positionLocation = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    var timeLocation = gl.getUniformLocation(program, 'u_time');
    var resolutionLocation = gl.getUniformLocation(program, 'u_resolution');

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    resize();
    window.addEventListener('resize', resize);

    var startTime = Date.now();
    function render() {
      gl.uniform1f(timeLocation, (Date.now() - startTime) / 1000.0);
      gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      requestAnimationFrame(render);
    }
    render();
  }

  function domFallback(canvas) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var gap = 52;
    var t = 0;

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    function loop() {
      requestAnimationFrame(loop);
      t += 0.016;

      var W = window.innerWidth;
      var H = window.innerHeight;
      var breath = 0.5 + 0.5 * Math.sin(t * 0.35);

      ctx.clearRect(0, 0, W, H);

      var bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, 'rgba(140, 85, 45, ' + (0.15 + breath * 0.08).toFixed(3) + ')');
      bg.addColorStop(0.5, 'rgba(200, 120, 60, ' + (0.22 + breath * 0.1).toFixed(3) + ')');
      bg.addColorStop(1, 'rgba(92, 56, 34, 0.05)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      for (var y = gap; y < H + gap; y += gap) {
        for (var x = gap; x < W + gap; x += gap) {
          var pulse = 0.5 + 0.5 * Math.sin(t * 0.35 + (x + y) / 180);
          var cx = x / W - 0.5;
          var cy = y / H - 0.5;
          var depth = 1 - Math.min(1, Math.hypot(cx, cy) / 0.82);
          var a = (0.12 + pulse * 0.32) * (0.3 + 0.7 * depth);
          var r = 0.65 + pulse * 1.4;
          ctx.beginPath();
          ctx.fillStyle = 'rgba(210,115,55,' + a.toFixed(3) + ')';
          ctx.arc(x, y, r, 0, 6.2832);
          ctx.fill();
        }
      }
    }
    loop();
  }

  global.initBgField = initBgField;

  function initProjectBgField(canvasId) {
    var canvas = document.getElementById(canvasId);
    if (!canvas || canvas.dataset.on) return;
    canvas.dataset.on = '1';

    var mx = 0;
    var my = 0;
    var tx = 0;
    var ty = 0;

    window.addEventListener('pointermove', function (e) {
      mx = e.clientX / window.innerWidth - 0.5;
      my = e.clientY / window.innerHeight - 0.5;
    });

    var gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: true })
      || canvas.getContext('experimental-webgl');

    if (gl) {
      webglDots(canvas, gl, function () { return [tx, ty]; }, function () {
        tx += (mx - tx) * 0.05;
        ty += (my - ty) * 0.05;
      });
    } else {
      domDots(canvas, function () { return [tx, ty]; }, function () {
        tx += (mx - tx) * 0.05;
        ty += (my - ty) * 0.05;
      });
    }
  }

  function webglDots(canvas, gl, getDrift, step) {
    var vsrc = 'attribute vec2 p; void main(){ gl_Position = vec4(p,0.0,1.0); }';
    var fsrc = [
      'precision highp float;',
      'uniform vec2 u_res; uniform float u_time; uniform vec2 u_drift;',
      'void main(){',
      '  vec2 frag = gl_FragCoord.xy;',
      '  float dpr = u_res.y > 1400.0 ? 2.0 : 1.0;',
      '  float gap = 30.0 * dpr;',
      '  vec2 drift = u_drift * 26.0 * dpr;',
      '  vec2 pos = frag + drift;',
      '  vec2 cell = floor(pos / gap);',
      '  vec2 q = mod(pos, gap) - gap * 0.5;',
      '  float d = length(q);',
      '  float phase = u_time * 0.6 + (cell.x + cell.y) * 0.22;',
      '  float pulse = 0.5 + 0.5 * sin(phase);',
      '  float radius = (0.8 + pulse * 1.7) * dpr;',
      '  float dot = smoothstep(radius, radius - 1.4 * dpr, d);',
      '  vec2 c = frag / u_res - 0.5;',
      '  float depth = 1.0 - smoothstep(0.0, 0.78, length(c));',
      '  float a = dot * (0.22 + pulse * 0.55) * (0.35 + 0.65 * depth);',
      '  vec3 col = mix(vec3(0.78,0.40,0.16), vec3(0.86,0.52,0.24), pulse);',
      '  gl_FragColor = vec4(col, a);',
      '}'
    ].join('\n');

    function mk(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    }

    var prog = gl.createProgram();
    gl.attachShader(prog, mk(gl.VERTEX_SHADER, vsrc));
    gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, fsrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var uRes = gl.getUniformLocation(prog, 'u_res');
    var uTime = gl.getUniformLocation(prog, 'u_time');
    var uDrift = gl.getUniformLocation(prog, 'u_drift');

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    resize();
    window.addEventListener('resize', resize);

    var start = performance.now();
    var last = 0;
    function loop(now) {
      requestAnimationFrame(loop);
      if (now - last < 33) return;
      last = now;
      step();
      var d = getDrift();
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, (now - start) / 1000);
      gl.uniform2f(uDrift, d[0], d[1]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    requestAnimationFrame(loop);
  }

  function domDots(canvas, getDrift, step) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var gap = 30;
    var t = 0;

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    function loop() {
      requestAnimationFrame(loop);
      t += 0.05;
      step();

      var W = canvas.width;
      var H = canvas.height;
      var d = getDrift();
      var dx = d[0] * 22;
      var dy = d[1] * 22;

      ctx.clearRect(0, 0, W, H);

      for (var y = gap; y < H + gap; y += gap) {
        for (var x = gap; x < W + gap; x += gap) {
          var pulse = 0.5 + 0.5 * Math.sin(t * 0.6 + (x + y) / 130);
          var cx = x / W - 0.5;
          var cy = y / H - 0.5;
          var depth = 1 - Math.min(1, Math.hypot(cx, cy) / 0.78);
          var a = (0.22 + pulse * 0.55) * (0.35 + 0.65 * depth);
          ctx.beginPath();
          ctx.fillStyle = 'rgba(210,115,55,' + a.toFixed(3) + ')';
          ctx.arc(x + dx, y + dy, 0.8 + pulse * 1.7, 0, 6.2832);
          ctx.fill();
        }
      }
    }
    loop();
  }

  global.initProjectBgField = initProjectBgField;
})(typeof window !== 'undefined' ? window : this);
