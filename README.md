# Shashikant Chavan — Software Engineer

An interactive software engineering portfolio featuring a cinematic 3D hero, project case studies, real-time browser demonstrations, research, education, and contact information.

## Run locally

No build step or package installation is needed. Serve the repository root with a local HTTP server:

```sh
python -m http.server 8000
```

Open http://localhost:8000. For the cryptography demo, use a secure context (HTTPS or localhost).

## Included demonstrations

- ScaleFlow: discrete-event architecture and traffic simulation.
- CipherLink: local AES-GCM authenticated encryption and tamper detection.
- AttendAI: image luminance conversion and Sobel-based edge mapping on generated artwork.
- Quantum Observatory: illustrative BB84 simulation with noise and intercept–resend.
- Smart Pen Studio: in-browser digital stroke capture and replay.

All demos operate locally. Simulated performance and research outputs are illustrative, not production metrics or physical hardware results.

## GitHub Pages

Publish the `main` branch from the repository root. The static website uses relative asset paths and can be served without a build pipeline.
