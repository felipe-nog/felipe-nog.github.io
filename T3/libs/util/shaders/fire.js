/**
 * @author     mattatz        https://github.com/mattatz
 * Refactoring rodrigoluis    https://github.com/rodrigoluis
 * Ray tracing based real-time procedural volumetric fire object for three.js
 */

import * as THREE from 'three';
import FireShader from './fireShader.js'

/** Shader volumétrico de fogo usado no exemplo exampleShaderFire.js. */
export default class Fire extends THREE.Mesh {
   constructor(fireTex) { 
      var fireMaterial = new THREE.ShaderMaterial({
         defines: FireShader.defines,
         uniforms: THREE.UniformsUtils.clone(FireShader.uniforms),
         vertexShader: FireShader.vertexShader,
         fragmentShader: FireShader.fragmentShader,
         transparent: true,
         depthWrite: false,
         depthTest: true
      });

      // initialize uniforms 
      fireMaterial.uniforms.fireTex.value = fireTex;
      fireMaterial.uniforms.invModelMatrix.value = new THREE.Matrix4();
      fireMaterial.uniforms.seed.value = Math.random() * 100.0;

      super(new THREE.BoxGeometry(1.0, 1.0, 1.0), fireMaterial);
      this.userData.isFire = true;
      this.setFileScale()
   }

   setFileScale(value = new THREE.Vector3(1.0, 2.5, 1.0))
   {
      this.fireScale = value;
   }

   update(clockOrTime) {
      // Aceita tanto a API usada no exemplo (Timer) quanto tempo absoluto.
      let time = clockOrTime;
      if (typeof clockOrTime !== 'number') {
         clockOrTime.update();
         time = clockOrTime.getElapsed();
      }

      var invModelMatrix = this.material.uniforms.invModelMatrix.value;
      this.updateMatrixWorld();
      invModelMatrix.copy(this.matrixWorld).invert();

      if (time !== undefined) {
         this.material.uniforms.time.value = time;
      }

      this.material.uniforms.invModelMatrix.value = invModelMatrix;
      this.material.uniforms.scale.value = this.fireScale;
   };
};
