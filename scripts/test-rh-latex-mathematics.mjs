// Independent mathematics-only regression gate. No Office, browser or external service required.
import {spawnSync} from 'node:child_process';
const suites=["exact-polynomial","number-theory","number-theory-routing","exact-matrix","exact-jordan","rational-roots","exact-ode","forced-ode","matrix-exponential","laplace","multivariate","constrained","multivariate-taylor","signal","probability","markov","ctmc","continuous-probability","inference","real-roots","sign-analysis","rational-calculus","rational-integral","rational-analysis","groebner","algebraic-systems","certified-numerics","advanced-math","polynomial-pde","math-console","numerical-geometry","advanced-systems","approximation","math-input","research"];
const result=spawnSync(process.execPath,['--test','--test-concurrency=2',...suites.map(n=>'scripts/test-rh-latex-'+n+'.mjs')],{stdio:'inherit'});
if(result.error)throw result.error;
process.exitCode=result.status??1;
