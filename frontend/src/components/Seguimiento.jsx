import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api';
import { formatearEstado } from '../utils/textoUI';
import { formatearFechaBogota } from '../utils/fecha';
import Footer from './Footer';

function Seguimiento({ embebido = false }) {
  const [searchParams] = useSearchParams();
  const [codigo, setCodigo] = useState(searchParams.get('codigo') || '');
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [ferreteriasCoincidentes, setFerreteriasCoincidentes] = useState([]);
  const [ferreteriaElegida, setFerreteriaElegida] = useState('');

  const buscarPorCodigo = useCallback(async (codigoBuscado, ferreteriaSlug = '') => {
    setError('');
    setResultado(null);
    setFerreteriasCoincidentes([]);
    setFerreteriaElegida('');
    setCargando(true);
    try {
      const parametros = new URLSearchParams({ codigo: codigoBuscado });
      if (ferreteriaSlug) parametros.set('ferreteria', ferreteriaSlug);
      const datos = await apiFetch(`seguimiento.php?${parametros.toString()}`);
      setResultado(datos);
    } catch (err) {
      if (err.status === 409 && Array.isArray(err.data?.ferreterias)) {
        setFerreteriasCoincidentes(err.data.ferreterias);
      } else {
        setError(err.message);
      }
    } finally {
      setCargando(false);
    }
  }, []);

  // Si el link (por ejemplo, el que llega por WhatsApp) trae ?codigo=..., buscamos automáticamente.
  useEffect(() => {
    const codigoUrl = searchParams.get('codigo');
    if (codigoUrl) {
      const ferreteriaSlug = searchParams.get('ferreteria') || '';
      const temporizador = setTimeout(() => buscarPorCodigo(codigoUrl, ferreteriaSlug), 0);
      return () => clearTimeout(temporizador);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function buscarOrden(e) {
    e.preventDefault();
    buscarPorCodigo(codigo, searchParams.get('ferreteria') || '');
  }

  function seleccionarFerreteria(e) {
    e.preventDefault();
    if (ferreteriaElegida) {
      buscarPorCodigo(codigo, ferreteriaElegida);
    }
  }

  return (
    <div className={embebido ? 'tracking-embedded' : 'tracking-page min-vh-100 bg-light'}>
      {!embebido && (
        <header className="public-header container-fluid border-bottom bg-white">
          <a href="https://expertools.com.co" className="brand d-flex align-items-center text-decoration-none"><img className="brand-logo" src="/logo-expertools.png" alt="Tool360" /></a>
        </header>
      )}
      <main className={embebido ? 'tracking-main tracking-main-embedded container-fluid p-0' : 'tracking-main container py-5'}>
        <div className="row justify-content-center">
          <div className="col-12">
            <span className="eyebrow text-uppercase fw-semibold">Seguimiento en tiempo real</span>
            <h1 className="display-5 fw-semibold mt-2 mb-3">Seguimiento de tu reparación</h1>
            <p className="page-lead text-secondary mb-4">Ingresa el código que te dieron en recepción para consultar tu artículo. Si el código aparece en más de una ferretería, podrás seleccionar la tuya.</p>

            <form onSubmit={buscarOrden} className="tracking-form input-group mb-4">
              <input
                className="form-control"
                type="text"
                placeholder="Ej: TL-000"
                value={codigo}
                onChange={(e) => {
                  setCodigo(e.target.value);
                  setFerreteriasCoincidentes([]);
                  setFerreteriaElegida('');
                  setError('');
                  setResultado(null);
                }}
                required
              />
              <button className="btn btn-primary px-4" type="submit" disabled={cargando}>Consultar</button>
            </form>

            {cargando && <p className="muted text-secondary">Buscando...</p>}
            {error && <p className="message error alert alert-danger" role="alert">{error}</p>}
            {ferreteriasCoincidentes.length > 0 && (
              <form onSubmit={seleccionarFerreteria} className="card card-body shadow-sm border-0 mb-4">
                <label className="form-label fw-semibold" htmlFor="ferreteria-seguimiento">
                  ¿A cuál ferretería pertenece tu orden?
                </label>
                <select
                  id="ferreteria-seguimiento"
                  className="form-select mb-3"
                  value={ferreteriaElegida}
                  onChange={(e) => setFerreteriaElegida(e.target.value)}
                  required
                >
                  <option value="">Selecciona una ferretería</option>
                  {ferreteriasCoincidentes.map((ferreteria) => (
                    <option key={ferreteria.slug} value={ferreteria.slug}>
                      {ferreteria.nombre_comercial}
                    </option>
                  ))}
                </select>
                <button className="btn btn-primary align-self-start" type="submit" disabled={cargando || !ferreteriaElegida}>
                  Consultar orden
                </button>
              </form>
            )}

            {resultado && (
              <div className="tracking-result card shadow-sm rounded-3 border-0">
                <div className="card-body p-4">
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                    <div>
                      {resultado.ferreteria_nombre && <span className="small text-secondary">{resultado.ferreteria_nombre}</span>}
                      <span className="small text-uppercase text-secondary fw-semibold">Código de seguimiento</span>
                      <h2 className="h4 mb-0 mt-1">{resultado.codigo_seguimiento}</h2>
                    </div>
                    <p className="mb-0">
                      <span className="text-secondary me-2">Estado actual:</span>
                      <strong className="badge rounded-pill bg-success-subtle text-success">{formatearEstado(resultado.estado_actual)}</strong>
                    </p>
                  </div>

                  <h3 className="h6 text-uppercase text-secondary fw-semibold mb-3">Línea de tiempo</h3>
                  <ul className="list-group list-group-flush">
                    {resultado.linea_tiempo.map((paso, index) => (
                      // Usamos el índice como key aquí porque estos pasos no tienen
                      // un id único propio, y la lista no se reordena ni edita.
                      <li key={index} className="list-group-item px-0 py-3 d-flex justify-content-between align-items-center gap-3">
                        <span className="fw-medium">{formatearEstado(paso.estado)}</span>
                        <time className="small text-secondary text-nowrap">{formatearFechaBogota(paso.fecha)}</time>
                      </li>
                    ))}
                  </ul>

                  {resultado.cotizacion && (
                    <div className="public-quote mt-4">
                      <h3 className="h6 text-uppercase text-secondary fw-semibold mb-3">Diagnóstico y cotización</h3>
                      {resultado.cotizacion.diagnostico && (
                        <p className="mb-2"><strong>Diagnóstico:</strong> {resultado.cotizacion.diagnostico}</p>
                      )}
                      {resultado.cotizacion.repuestos?.length > 0 && (
                        <ul className="list-group list-group-flush mb-2">
                          {resultado.cotizacion.repuestos.map((repuesto, index) => (
                            <li key={`repuesto-${index}`} className="list-group-item px-0 py-2 d-flex justify-content-between align-items-center gap-3">
                              <span>{repuesto.nombre} {repuesto.cantidad > 1 ? `(x${repuesto.cantidad})` : ''}</span>
                              <strong>${Number(repuesto.precio_total).toLocaleString('es-CO')}</strong>
                            </li>
                          ))}
                        </ul>
                      )}
                      {Number(resultado.cotizacion.iva_porcentaje) > 0 && (
                        <>
                          <p className="mb-1 text-secondary">Subtotal: ${Number(resultado.cotizacion.subtotal || 0).toLocaleString('es-CO')}</p>
                          <p className="mb-1 text-secondary">
                            IVA ({Number(resultado.cotizacion.iva_porcentaje)}%): ${Number(resultado.cotizacion.iva || 0).toLocaleString('es-CO')}
                          </p>
                        </>
                      )}
                      <p className="mb-1"><strong>Total: ${Number(resultado.cotizacion.total || 0).toLocaleString('es-CO')}</strong></p>
                      {Number(resultado.cotizacion.abono) > 0 && (
                        <p className="mb-0 text-secondary">Abono requerido: ${Number(resultado.cotizacion.abono).toLocaleString('es-CO')}</p>
                      )}
                    </div>
                  )}
                  {resultado.comentarios?.length > 0 && (
                    <div className="public-comments">
                      <h3 className="h6 text-uppercase text-secondary fw-semibold mb-3">Comentarios del servicio</h3>
                      {resultado.comentarios.map((comentario, index) => (
                        <p key={`${comentario.fecha}-${index}`}>
                          <span>{comentario.fecha}</span>{comentario.comentario}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
      {!embebido && <Footer />}
    </div>
  );
}

export default Seguimiento;
