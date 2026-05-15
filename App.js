import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { useAudioPlayer } from "expo-audio";

const STORAGE_KEY = "historial_calculo_mental";

const sonidoCorrecto = require("./assets/sounds/correct.wav");
const sonidoIncorrecto = require("./assets/sounds/wrong.wav");
const sonidoTimeout = require("./assets/sounds/timeout.wav");
const sonidoTick = require("./assets/sounds/tick.wav");
const sonidoFinal = require("./assets/sounds/finish.wav");
const musicaFondo = require("./assets/sounds/background.wav");

const dificultades = {
  facil: {
    nombre: "Fácil",
    min: 1,
    max: 10,
    operadores: ["+", "-"],
    tiempo: 12,
    tiempoTotalContraReloj: 60,
  },
  medio: {
    nombre: "Medio",
    min: 5,
    max: 30,
    operadores: ["+", "-", "*"],
    tiempo: 10,
    tiempoTotalContraReloj: 45,
  },
  dificil: {
    nombre: "Difícil",
    min: 10,
    max: 80,
    operadores: ["+", "-", "*"],
    tiempo: 8,
    tiempoTotalContraReloj: 30,
  },
};

const modosJuego = {
  clasico: "Modo clásico",
  verdaderoFalso: "Verdadero / Falso",
  multipleChoice: "Multiple choice",
  contraReloj: "Contra reloj",
};

const filtrosHistorial = {
  todos: "Todos",
  clasico: "Clásico",
  verdaderoFalso: "Verdadero/Falso",
  multipleChoice: "Multiple choice",
  contraReloj: "Contra reloj",
};

function numeroAleatorio(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function calcularResultado(numero1, numero2, operador) {
  if (operador === "+") return numero1 + numero2;
  if (operador === "-") return numero1 - numero2;
  if (operador === "*") return numero1 * numero2;
  return 0;
}

function generarOperacion(dificultadSeleccionada, rachaActual = 0) {
  const config = dificultades[dificultadSeleccionada];

  const operador =
    config.operadores[numeroAleatorio(0, config.operadores.length - 1)];

  const aumentoPorRacha = Math.floor(rachaActual / 5) * 5;

  const min = config.min;
  const max = config.max + aumentoPorRacha;

  let numero1 = numeroAleatorio(min, max);
  let numero2 = numeroAleatorio(min, max);

  if (operador === "-" && numero2 > numero1) {
    const aux = numero1;
    numero1 = numero2;
    numero2 = aux;
  }

  const resultado = calcularResultado(numero1, numero2, operador);

  return {
    texto: `${numero1} ${operador} ${numero2}`,
    resultado,
  };
}

function mezclarArray(array) {
  return array.sort(() => Math.random() - 0.5);
}

function generarOpcionesMultipleChoice(resultadoCorrecto) {
  const opciones = new Set();

  opciones.add(resultadoCorrecto);

  while (opciones.size < 4) {
    let variacion = numeroAleatorio(-10, 10);

    if (variacion === 0) {
      variacion = 1;
    }

    const opcionIncorrecta = resultadoCorrecto + variacion;

    if (opcionIncorrecta >= 0) {
      opciones.add(opcionIncorrecta);
    }
  }

  return mezclarArray(Array.from(opciones));
}

function generarPregunta(dificultadSeleccionada, modoSeleccionado, rachaActual = 0) {
  const operacion = generarOperacion(dificultadSeleccionada, rachaActual);

  if (modoSeleccionado === "verdaderoFalso") {
    const esVerdadera = Math.random() > 0.5;
    let resultadoMostrado = operacion.resultado;

    if (!esVerdadera) {
      resultadoMostrado = operacion.resultado + numeroAleatorio(-5, 5);

      if (resultadoMostrado === operacion.resultado) {
        resultadoMostrado += 1;
      }

      if (resultadoMostrado < 0) {
        resultadoMostrado = operacion.resultado + 1;
      }
    }

    return {
      texto: `${operacion.texto} = ${resultadoMostrado}`,
      resultado: operacion.resultado,
      esVerdadera,
      opciones: [],
    };
  }

  if (modoSeleccionado === "multipleChoice") {
    return {
      texto: operacion.texto,
      resultado: operacion.resultado,
      opciones: generarOpcionesMultipleChoice(operacion.resultado),
    };
  }

  return {
    texto: operacion.texto,
    resultado: operacion.resultado,
    opciones: [],
  };
}

function calcularPromedio(tiempos) {
  if (tiempos.length === 0) return 0;
  return tiempos.reduce((total, tiempo) => total + tiempo, 0) / tiempos.length;
}

function obtenerMedalla(precision, puntaje, maxRacha) {
  if (precision >= 90 && puntaje >= 500 && maxRacha >= 6) {
    return "🏆 Maestro mental";
  }

  if (precision >= 80 && maxRacha >= 4) {
    return "🥇 Experto";
  }

  if (precision >= 60) {
    return "🥈 Rápido";
  }

  return "🥉 Principiante";
}

function obtenerRecomendacion(precision, tiempoPromedio, maxRacha) {
  if (precision >= 85 && tiempoPromedio <= 4 && maxRacha >= 5) {
    return "Excelente desempeño: alta precisión, buena velocidad y una racha sólida.";
  }

  if (precision >= 80 && tiempoPromedio > 4) {
    return "Muy buena precisión. Podés mejorar intentando responder con mayor velocidad.";
  }

  if (precision < 60) {
    return "Conviene practicar con una dificultad menor para mejorar la precisión.";
  }

  if (maxRacha < 3) {
    return "Buen intento. El próximo objetivo es sostener rachas de respuestas correctas.";
  }

  return "Buen desempeño general. Seguí practicando para mejorar velocidad y consistencia.";
}

function calcularTiempoDinamico(dificultadSeleccionada, rachaActual, numeroPregunta) {
  const tiempoBase = dificultades[dificultadSeleccionada].tiempo;

  const reduccionPorRacha = Math.floor(rachaActual / 3);
  const reduccionPorProgreso = Math.floor(Math.max(0, numeroPregunta - 1) / 5);

  const tiempoCalculado = tiempoBase - reduccionPorRacha - reduccionPorProgreso;

  return Math.max(4, tiempoCalculado);
}

export default function App() {
  const [pantalla, setPantalla] = useState("menu");

  const [dificultad, setDificultad] = useState("facil");
  const [modo, setModo] = useState("clasico");
  const [cantidadPreguntas, setCantidadPreguntas] = useState("10");

  const [preguntaActual, setPreguntaActual] = useState(null);
  const [numeroPregunta, setNumeroPregunta] = useState(0);
  const [respuestaUsuario, setRespuestaUsuario] = useState("");

  const [puntaje, setPuntaje] = useState(0);
  const [correctas, setCorrectas] = useState(0);
  const [incorrectas, setIncorrectas] = useState(0);
  const [sinResponder, setSinResponder] = useState(0);

  const [racha, setRacha] = useState(0);
  const [maxRacha, setMaxRacha] = useState(0);

  const [tiempoRestante, setTiempoRestante] = useState(0);
  const [tiempoPreguntaActual, setTiempoPreguntaActual] = useState(0);
  const [inicioPregunta, setInicioPregunta] = useState(null);
  const [tiemposRespuesta, setTiemposRespuesta] = useState([]);

  const [historial, setHistorial] = useState([]);
  const [filtroHistorial, setFiltroHistorial] = useState("todos");

  const [resultadoActual, setResultadoActual] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [sonidoActivo, setSonidoActivo] = useState(true);
  const [musicaActiva, setMusicaActiva] = useState(false);
  const [dificultadDinamica, setDificultadDinamica] = useState(true);

  const playerCorrecto = useAudioPlayer(sonidoCorrecto);
  const playerIncorrecto = useAudioPlayer(sonidoIncorrecto);
  const playerTimeout = useAudioPlayer(sonidoTimeout);
  const playerTick = useAudioPlayer(sonidoTick);
const playerFinal = useAudioPlayer(sonidoFinal);
const playerMusica = useAudioPlayer(musicaFondo);

  const procesandoRespuestaRef = useRef(false);

  const entradaOpacidad = useRef(new Animated.Value(1)).current;
  const entradaY = useRef(new Animated.Value(0)).current;
  const entradaEscala = useRef(new Animated.Value(1)).current;
  const pulsoTiempo = useRef(new Animated.Value(1)).current;
  const shakeX = useRef(new Animated.Value(0)).current;
  const pantallaOpacidad = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    cargarHistorial();
  }, []);

  useEffect(() => {
    try {
      playerCorrecto.volume = 1;
      playerIncorrecto.volume = 1;
      playerTimeout.volume = 1;
playerTick.volume = 0.75;
playerFinal.volume = 0.9;
playerMusica.volume = 0.22;
      playerMusica.loop = true;

      playerCorrecto.seekTo(0);
      playerIncorrecto.seekTo(0);
      playerTimeout.seekTo(0);
      playerTick.seekTo(0);
      playerMusica.seekTo(0);
      playerFinal.seekTo(0);
    } catch (error) {
      console.log("Error configurando audio:", error);
    }
  }, []);

useEffect(() => {
  try {
    const debeSonarMusica =
      pantalla === "juego" && musicaActiva && sonidoActivo;

    if (debeSonarMusica) {
      playerMusica.seekTo(0);
      playerMusica.play();
    } else {
      playerMusica.pause();
      playerMusica.seekTo(0);
    }
  } catch (error) {
    console.log("Error con música:", error);
  }
}, [pantalla, musicaActiva, sonidoActivo]);

  useEffect(() => {
    pantallaOpacidad.setValue(0);

    Animated.timing(pantallaOpacidad, {
      toValue: 1,
      duration: 260,
      useNativeDriver: true,
    }).start();
  }, [pantalla]);

  useEffect(() => {
    if (!preguntaActual) return;

    entradaOpacidad.setValue(0);
    entradaY.setValue(18);
    entradaEscala.setValue(0.96);
    shakeX.setValue(0);

    Animated.parallel([
      Animated.timing(entradaOpacidad, {
        toValue: 1,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.timing(entradaY, {
        toValue: 0,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.spring(entradaEscala, {
        toValue: 1,
        friction: 6,
        tension: 70,
        useNativeDriver: true,
      }),
    ]).start();
  }, [preguntaActual]);

  useEffect(() => {
    if (pantalla !== "juego" || !preguntaActual) return;

    if (tiempoRestante <= 0) {
      manejarSinRespuesta();
      return;
    }

    const timer = setTimeout(() => {
      setTiempoRestante((valorAnterior) => valorAnterior - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [tiempoRestante, pantalla, preguntaActual]);

  useEffect(() => {
    if (pantalla === "juego" && tiempoRestante > 0 && tiempoRestante <= 5) {
      Animated.sequence([
        Animated.timing(pulsoTiempo, {
          toValue: 1.08,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(pulsoTiempo, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();

      reproducirSonido(playerTick);
    }
  }, [tiempoRestante]);

  function reproducirSonido(player) {
    if (!sonidoActivo || !player) return;

    try {
      player.pause();
      player.seekTo(0);

      setTimeout(() => {
        player.play();
      }, 30);
    } catch (error) {
      console.log("Error reproduciendo sonido:", error);
    }
  }

  function animarError() {
    shakeX.setValue(0);

    Animated.sequence([
      Animated.timing(shakeX, {
        toValue: 10,
        duration: 45,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: -10,
        duration: 45,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: 8,
        duration: 45,
        useNativeDriver: true,
      }),
      Animated.timing(shakeX, {
        toValue: 0,
        duration: 45,
        useNativeDriver: true,
      }),
    ]).start();
  }

  async function cargarHistorial() {
    try {
      const datosGuardados = await AsyncStorage.getItem(STORAGE_KEY);

      if (datosGuardados) {
        setHistorial(JSON.parse(datosGuardados));
      }
    } catch (error) {
      console.log("Error cargando historial:", error);
    }
  }

  async function guardarEnHistorial(nuevoResultado) {
    try {
      const historialActualizado = [nuevoResultado, ...historial].slice(0, 15);
      setHistorial(historialActualizado);

      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(historialActualizado)
      );
    } catch (error) {
      console.log("Error guardando historial:", error);
    }
  }

  async function borrarHistorial() {
    Alert.alert(
      "Borrar historial",
      "¿Seguro que querés borrar todas las partidas guardadas?",
      [
        {
          text: "Cancelar",
          style: "cancel",
        },
        {
          text: "Borrar",
          style: "destructive",
          onPress: async () => {
            await AsyncStorage.removeItem(STORAGE_KEY);
            setHistorial([]);
          },
        },
      ]
    );
  }

  function mostrarInstrucciones() {
    Alert.alert(
      "Instrucciones",
      "Elegí una dificultad y un modo de juego.\n\nClásico: ingresás el resultado.\nVerdadero/Falso: decidís si la igualdad es correcta.\nMultiple choice: elegís una de 4 opciones.\nContra reloj: respondés hasta fallar o quedarte sin tiempo.\n\nPuntaje:\nCorrecta rápida: +100\nCorrecta: +70\nIncorrecta: -30\nSin respuesta: -50\nBonus de racha cada 3 correctas: +50\n\nDificultad dinámica:\nSi está activada, el tiempo baja progresivamente y las operaciones pueden volverse más exigentes."
    );
  }

  function crearNuevaPregunta(
    numero,
    reiniciarTiempo = true,
    rachaParaCalculo = racha
  ) {
    const nuevaPregunta = generarPregunta(dificultad, modo, rachaParaCalculo);

    procesandoRespuestaRef.current = false;

    setFeedback(null);
    setPreguntaActual(nuevaPregunta);
    setNumeroPregunta(numero);
    setRespuestaUsuario("");
    setInicioPregunta(Date.now());

    if (modo !== "contraReloj" && reiniciarTiempo) {
      const nuevoTiempo = dificultadDinamica
        ? calcularTiempoDinamico(dificultad, rachaParaCalculo, numero)
        : dificultades[dificultad].tiempo;

      setTiempoPreguntaActual(nuevoTiempo);
      setTiempoRestante(nuevoTiempo);
    }
  }

  function iniciarJuego() {
    const totalPreguntas = Number(cantidadPreguntas);

    if (modo !== "contraReloj") {
      if (!totalPreguntas || totalPreguntas <= 0) {
        Alert.alert("Atención", "Ingresá una cantidad válida de preguntas.");
        return;
      }
    }

    setPuntaje(0);
    setCorrectas(0);
    setIncorrectas(0);
    setSinResponder(0);
    setRacha(0);
    setMaxRacha(0);
    setTiemposRespuesta([]);
    setResultadoActual(null);
    setFeedback(null);
    setPantalla("juego");

    if (modo === "contraReloj") {
      setTiempoPreguntaActual(dificultades[dificultad].tiempo);
      setTiempoRestante(dificultades[dificultad].tiempoTotalContraReloj);
      crearNuevaPregunta(1, false, 0);
    } else {
      crearNuevaPregunta(1, true, 0);
    }
  }

  function calcularPuntaje(esCorrecta, tiempoRespuesta, nuevaRacha) {
    const tiempoMaximo = tiempoPreguntaActual || dificultades[dificultad].tiempo;

    if (!esCorrecta) {
      return -30;
    }

    const puntosBase = tiempoRespuesta <= tiempoMaximo * 0.75 ? 100 : 70;
    const bonusRacha = nuevaRacha > 0 && nuevaRacha % 3 === 0 ? 50 : 0;

    return puntosBase + bonusRacha;
  }

  async function finalizarJuego(datosFinales) {
    procesandoRespuestaRef.current = true;

    const operaciones =
      datosFinales.correctas +
      datosFinales.incorrectas +
      datosFinales.sinResponder;

    const precision =
      operaciones > 0
        ? Math.round((datosFinales.correctas / operaciones) * 100)
        : 0;

    const promedio = calcularPromedio(datosFinales.tiemposRespuesta);
    const tiempoPromedio = Number(promedio.toFixed(2));

    const medalla = obtenerMedalla(
      precision,
      datosFinales.puntaje,
      datosFinales.maxRacha
    );

    const recomendacion = obtenerRecomendacion(
      precision,
      tiempoPromedio,
      datosFinales.maxRacha
    );

    const resultado = {
      id: Date.now().toString(),
      fecha: new Date().toLocaleString(),
      dificultad: dificultades[dificultad].nombre,
      modo: modosJuego[modo],
      modoKey: modo,
      puntaje: datosFinales.puntaje,
      correctas: datosFinales.correctas,
      incorrectas: datosFinales.incorrectas,
      sinResponder: datosFinales.sinResponder,
      operaciones,
      tiempoPromedio,
      precision,
      maxRacha: datosFinales.maxRacha,
      medalla,
      recomendacion,
      dificultadDinamica,
    };

setResultadoActual(resultado);
await guardarEnHistorial(resultado);

reproducirSonido(playerFinal);

setPantalla("resultado");
  }

  function continuarLuegoDeRespuesta(datosFinales, debeFinalizar, rachaParaSiguiente) {
    setTimeout(() => {
      if (debeFinalizar) {
        finalizarJuego(datosFinales);
      } else {
        crearNuevaPregunta(
          numeroPregunta + 1,
          modo !== "contraReloj",
          rachaParaSiguiente
        );
      }
    }, 550);
  }

  function responder(respuesta = null) {
    if (procesandoRespuestaRef.current) return;

    if (
      (modo === "clasico" || modo === "contraReloj") &&
      respuestaUsuario.trim() === ""
    ) {
      Alert.alert("Atención", "Ingresá una respuesta.");
      return;
    }

    procesandoRespuestaRef.current = true;

    let esCorrecta = false;

    if (modo === "clasico" || modo === "contraReloj") {
      const respuestaNumerica = Number(respuestaUsuario);
      esCorrecta = respuestaNumerica === preguntaActual.resultado;
    }

    if (modo === "verdaderoFalso") {
      esCorrecta = respuesta === preguntaActual.esVerdadera;
    }

    if (modo === "multipleChoice") {
      esCorrecta = respuesta === preguntaActual.resultado;
    }

    const tiempoRespuesta = (Date.now() - inicioPregunta) / 1000;

    const nuevaRacha = esCorrecta ? racha + 1 : 0;
    const nuevoMaxRacha = Math.max(maxRacha, nuevaRacha);
    const puntos = calcularPuntaje(esCorrecta, tiempoRespuesta, nuevaRacha);

    const nuevoPuntaje = puntaje + puntos;
    const nuevasCorrectas = correctas + (esCorrecta ? 1 : 0);
    const nuevasIncorrectas = incorrectas + (!esCorrecta ? 1 : 0);
    const nuevoSinResponder = sinResponder;
    const nuevosTiempos = [...tiemposRespuesta, tiempoRespuesta];

    setPuntaje(nuevoPuntaje);
    setCorrectas(nuevasCorrectas);
    setIncorrectas(nuevasIncorrectas);
    setRacha(nuevaRacha);
    setMaxRacha(nuevoMaxRacha);
    setTiemposRespuesta(nuevosTiempos);

    if (esCorrecta) {
      reproducirSonido(playerCorrecto);
    } else {
      reproducirSonido(playerIncorrecto);
      Vibration.vibrate(120);
      animarError();
    }

    setFeedback({
      tipo: esCorrecta ? "correcto" : "incorrecto",
      texto: esCorrecta
        ? nuevaRacha > 0 && nuevaRacha % 3 === 0
          ? `¡Correcto! +${puntos} 🔥 Bonus`
          : `¡Correcto! +${puntos}`
        : "Incorrecto -30",
    });

    const datosFinales = {
      puntaje: nuevoPuntaje,
      correctas: nuevasCorrectas,
      incorrectas: nuevasIncorrectas,
      sinResponder: nuevoSinResponder,
      tiemposRespuesta: nuevosTiempos,
      maxRacha: nuevoMaxRacha,
    };

    const debeFinalizarPorErrorContraReloj =
      modo === "contraReloj" && !esCorrecta;

    const debeFinalizarPorCantidad =
      modo !== "contraReloj" && numeroPregunta >= Number(cantidadPreguntas);

    continuarLuegoDeRespuesta(
      datosFinales,
      debeFinalizarPorErrorContraReloj || debeFinalizarPorCantidad,
      nuevaRacha
    );
  }

  function manejarSinRespuesta() {
    if (procesandoRespuestaRef.current) return;

    procesandoRespuestaRef.current = true;

    const nuevoPuntaje = puntaje - 50;
    const nuevoSinResponder = sinResponder + 1;

    setPuntaje(nuevoPuntaje);
    setSinResponder(nuevoSinResponder);
    setRacha(0);

    reproducirSonido(playerTimeout);
    Vibration.vibrate(180);
    animarError();

    setFeedback({
      tipo: "timeout",
      texto: "Sin respuesta -50",
    });

    const datosFinales = {
      puntaje: nuevoPuntaje,
      correctas,
      incorrectas,
      sinResponder: nuevoSinResponder,
      tiemposRespuesta,
      maxRacha,
    };

    const debeFinalizar =
      modo === "contraReloj" || numeroPregunta >= Number(cantidadPreguntas);

    continuarLuegoDeRespuesta(datosFinales, debeFinalizar, 0);
  }

  function volverAlMenu() {
    procesandoRespuestaRef.current = false;
    setPantalla("menu");
    setRespuestaUsuario("");
    setPreguntaActual(null);
    setTiempoRestante(0);
    setFeedback(null);
  }

  function agregarDigito(digito) {
    if (procesandoRespuestaRef.current) return;

    setRespuestaUsuario((valorActual) => {
      if (valorActual.length >= 8) return valorActual;

      if (valorActual === "0") {
        return digito;
      }

      return valorActual + digito;
    });
  }

  function borrarDigito() {
    if (procesandoRespuestaRef.current) return;
    setRespuestaUsuario((valorActual) => valorActual.slice(0, -1));
  }

  function limpiarRespuesta() {
    if (procesandoRespuestaRef.current) return;
    setRespuestaUsuario("");
  }

  const historialFiltrado =
    filtroHistorial === "todos"
      ? historial
      : historial.filter(
          (item) =>
            item.modoKey === filtroHistorial ||
            item.modo === modosJuego[filtroHistorial]
        );

  const top5 = [...historial]
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, 5);

  const mejorPuntaje =
    historial.length > 0
      ? Math.max(...historial.map((item) => item.puntaje))
      : 0;

  const mejorPuntajeConfiguracion =
    historial
      .filter(
        (item) =>
          (item.modoKey === modo || item.modo === modosJuego[modo]) &&
          item.dificultad === dificultades[dificultad].nombre
      )
      .map((item) => item.puntaje)
      .sort((a, b) => b - a)[0] || 0;

  const operacionesActuales = correctas + incorrectas + sinResponder;

  const precisionActual =
    operacionesActuales > 0
      ? Math.round((correctas / operacionesActuales) * 100)
      : 0;

  const progreso =
    modo === "contraReloj"
      ? Math.min(
          100,
          Math.round(
            100 -
              (tiempoRestante /
                dificultades[dificultad].tiempoTotalContraReloj) *
                100
          )
        )
      : Math.min(
          100,
          Math.round(
            (numeroPregunta / Math.max(1, Number(cantidadPreguntas))) * 100
          )
        );

  if (pantalla === "menu") {
    return (
      <LinearGradient
        colors={["#EEF2FF", "#DBEAFE", "#F8FAFC"]}
        style={styles.gradient}
      >
        <SafeAreaView style={styles.safeArea}>
          <Animated.View style={{ flex: 1, opacity: pantallaOpacidad }}>
            <ScrollView contentContainerStyle={styles.menuContainer}>
              <View style={styles.heroCard}>
                <Text style={styles.iconoTitulo}>🧠</Text>
                <Text style={styles.titulo}>Cálculo Mental</Text>
                <Text style={styles.descripcion}>
                  Entrená tu velocidad y precisión resolviendo operaciones bajo presión.
                </Text>
              </View>

              <View style={styles.card}>
                <Text style={styles.subtitulo}>Dificultad</Text>

                <View style={styles.fila}>
                  {Object.keys(dificultades).map((key) => (
                    <TouchableOpacity
                      key={key}
                      style={[
                        styles.botonOpcion,
                        dificultad === key && styles.botonSeleccionado,
                      ]}
                      onPress={() => setDificultad(key)}
                    >
                      <Text
                        style={[
                          styles.textoBoton,
                          dificultad === key && styles.textoBotonSeleccionado,
                        ]}
                      >
                        {dificultades[key].nombre}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.subtitulo}>Modo de juego</Text>

                {Object.keys(modosJuego).map((key) => (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.botonModo,
                      modo === key && styles.botonModoSeleccionado,
                    ]}
                    onPress={() => setModo(key)}
                  >
                    <Text
                      style={[
                        styles.textoBotonModo,
                        modo === key && styles.textoBotonModoSeleccionado,
                      ]}
                    >
                      {modosJuego[key]}
                    </Text>
                  </TouchableOpacity>
                ))}

                {modo !== "contraReloj" && (
                  <>
                    <Text style={styles.subtitulo}>Cantidad de preguntas</Text>

                    <TextInput
                      style={styles.input}
                      keyboardType="numeric"
                      value={cantidadPreguntas}
                      onChangeText={setCantidadPreguntas}
                    />
                  </>
                )}

                <TouchableOpacity
                  style={styles.switchRow}
                  onPress={() => setDificultadDinamica(!dificultadDinamica)}
                >
                  <Text style={styles.switchTexto}>Dificultad dinámica</Text>
                  <Text style={styles.switchEstado}>
                    {dificultadDinamica ? "ON" : "OFF"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.botonPrincipal}
                  onPress={iniciarJuego}
                >
                  <Text style={styles.textoBotonPrincipal}>Iniciar juego</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.botonInstrucciones}
                  onPress={mostrarInstrucciones}
                >
                  <Text style={styles.textoInstrucciones}>Ver instrucciones</Text>
                </TouchableOpacity>

                <View style={styles.controlesAudio}>
                  <TouchableOpacity
                    style={styles.botonAudio}
                    onPress={() => setSonidoActivo(!sonidoActivo)}
                  >
                    <Text style={styles.textoAudio}>
                      {sonidoActivo ? "🔊 Sonido ON" : "🔇 Sonido OFF"}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.botonAudio}
                    onPress={() => setMusicaActiva(!musicaActiva)}
                  >
                    <Text style={styles.textoAudio}>
                      {musicaActiva ? "🎵 Música ON" : "🎵 Música OFF"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.resumen}>
                <Text style={styles.resumenTitulo}>Configuración actual</Text>

                <Text style={styles.textoResumen}>
                  Dificultad: {dificultades[dificultad].nombre}
                </Text>

                <Text style={styles.textoResumen}>Modo: {modosJuego[modo]}</Text>

                {modo === "contraReloj" ? (
                  <Text style={styles.textoResumen}>
                    Tiempo total:{" "}
                    {dificultades[dificultad].tiempoTotalContraReloj} segundos
                  </Text>
                ) : (
                  <Text style={styles.textoResumen}>
                    Tiempo base por pregunta: {dificultades[dificultad].tiempo} segundos
                  </Text>
                )}

                <Text style={styles.textoResumen}>
                  Mejor puntaje en esta configuración: {mejorPuntajeConfiguracion}
                </Text>
              </View>

              {top5.length > 0 && (
                <>
                  <Text style={styles.seccionTitulo}>Ranking Top 5</Text>

                  {top5.map((item, index) => (
                    <View key={item.id} style={styles.rankingCard}>
                      <Text style={styles.rankingPosicion}>#{index + 1}</Text>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.rankingTitulo}>
                          {item.puntaje} pts - {item.modo}
                        </Text>
                        <Text style={styles.rankingDetalle}>
                          {item.dificultad} | Precisión {item.precision || 0}% | Racha{" "}
                          {item.maxRacha || 0}
                        </Text>
                      </View>
                    </View>
                  ))}
                </>
              )}

              <Text style={styles.seccionTitulo}>Historial</Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filtrosScroll}
              >
                {Object.keys(filtrosHistorial).map((key) => (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.filtroChip,
                      filtroHistorial === key && styles.filtroChipActivo,
                    ]}
                    onPress={() => setFiltroHistorial(key)}
                  >
                    <Text
                      style={[
                        styles.filtroTexto,
                        filtroHistorial === key && styles.filtroTextoActivo,
                      ]}
                    >
                      {filtrosHistorial[key]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {historialFiltrado.length === 0 ? (
                <View style={styles.historialCard}>
                  <Text style={styles.textoVacio}>
                    Todavía no hay partidas guardadas para este filtro.
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.mejorPuntajeCard}>
                    <Text style={styles.mejorPuntajeEmoji}>🏆</Text>
                    <Text style={styles.mejorPuntajeTexto}>
                      Mejor puntaje general: {mejorPuntaje}
                    </Text>
                  </View>

                  {historialFiltrado.map((item) => (
                    <View key={item.id} style={styles.historialCard}>
                      <Text style={styles.historialTitulo}>
                        {item.medalla || "🎯 Partida"}
                      </Text>
                      <Text style={styles.historialSubtitulo}>
                        {item.modo} - {item.dificultad}
                      </Text>
                      <Text style={styles.historialTexto}>
                        Puntaje: {item.puntaje}
                      </Text>
                      <Text style={styles.historialTexto}>
                        Correctas: {item.correctas} | Incorrectas:{" "}
                        {item.incorrectas}
                      </Text>
                      <Text style={styles.historialTexto}>
                        Precisión: {item.precision || 0}% | Racha máxima:{" "}
                        {item.maxRacha || 0}
                      </Text>
                      <Text style={styles.historialTexto}>
                        Tiempo promedio: {item.tiempoPromedio}s
                      </Text>
                      <Text style={styles.historialFecha}>{item.fecha}</Text>
                    </View>
                  ))}

                  <TouchableOpacity
                    style={styles.botonBorrar}
                    onPress={borrarHistorial}
                  >
                    <Text style={styles.textoBotonBorrar}>Borrar historial</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </Animated.View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  if (pantalla === "juego") {
    return (
      <LinearGradient colors={["#EFF6FF", "#F8FAFC"]} style={styles.gradient}>
        <SafeAreaView style={styles.safeArea}>
          <Animated.View style={{ flex: 1, opacity: pantallaOpacidad }}>
            <ScrollView
              contentContainerStyle={styles.gameContainer}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.gameHeader}>
                <View>
                  {modo === "contraReloj" ? (
                    <Text style={styles.info}>Pregunta {numeroPregunta}</Text>
                  ) : (
                    <Text style={styles.info}>
                      Pregunta {numeroPregunta} de {cantidadPreguntas}
                    </Text>
                  )}

                  <Text style={styles.infoSecundaria}>{modosJuego[modo]}</Text>
                </View>

                <View style={styles.scorePill}>
                  <Text style={styles.scoreTexto}>{puntaje}</Text>
                  <Text style={styles.scoreLabel}>pts</Text>
                </View>
              </View>

              <View style={styles.progresoContenedor}>
                <View style={[styles.progresoBarra, { width: `${progreso}%` }]} />
              </View>

              <View style={styles.statsLiveRow}>
                <View style={styles.statLivePill}>
                  <Text style={styles.statLiveValor}>🔥 {racha}</Text>
                  <Text style={styles.statLiveLabel}>racha</Text>
                </View>

                <View style={styles.statLivePill}>
                  <Text style={styles.statLiveValor}>{precisionActual}%</Text>
                  <Text style={styles.statLiveLabel}>precisión</Text>
                </View>

                <View style={styles.statLivePill}>
                  <Text style={styles.statLiveValor}>{maxRacha}</Text>
                  <Text style={styles.statLiveLabel}>máx.</Text>
                </View>
              </View>

              <Animated.View
                style={[
                  styles.tiempoCard,
                  tiempoRestante <= 5 && styles.tiempoCardUrgente,
                  { transform: [{ scale: pulsoTiempo }] },
                ]}
              >
                <Text
                  style={[
                    styles.tiempoTexto,
                    tiempoRestante <= 5 && styles.tiempoTextoUrgente,
                  ]}
                >
                  {modo === "contraReloj"
                    ? `Tiempo total: ${tiempoRestante}s`
                    : `Tiempo: ${tiempoRestante}s`}
                </Text>

                {modo !== "contraReloj" && dificultadDinamica && (
                  <Text style={styles.tiempoDetalle}>
                    Tiempo dinámico activo
                  </Text>
                )}
              </Animated.View>

              <Animated.View
                style={[
                  styles.operacionCard,
                  feedback?.tipo === "correcto" && styles.cardCorrecta,
                  feedback?.tipo === "incorrecto" && styles.cardIncorrecta,
                  feedback?.tipo === "timeout" && styles.cardTimeout,
                  {
                    opacity: entradaOpacidad,
                    transform: [
                      { translateY: entradaY },
                      { scale: entradaEscala },
                      { translateX: shakeX },
                    ],
                  },
                ]}
              >
                <Text style={styles.operacion}>{preguntaActual.texto}</Text>
              </Animated.View>

              {feedback && (
                <View
                  style={[
                    styles.feedbackCard,
                    feedback.tipo === "correcto" && styles.feedbackCorrecto,
                    feedback.tipo === "incorrecto" && styles.feedbackIncorrecto,
                    feedback.tipo === "timeout" && styles.feedbackTimeout,
                  ]}
                >
                  <Text style={styles.feedbackTexto}>{feedback.texto}</Text>
                </View>
              )}

              {(modo === "clasico" || modo === "contraReloj") && (
                <View style={styles.panelRespuesta}>
                  <View style={styles.displayRespuesta}>
                    <Text
                      style={[
                        styles.textoDisplayRespuesta,
                        !respuestaUsuario && styles.textoDisplayPlaceholder,
                      ]}
                    >
                      {respuestaUsuario || "Ingresá el resultado"}
                    </Text>
                  </View>

                  <View style={styles.tecladoNumerico}>
                    {["7", "8", "9", "4", "5", "6", "1", "2", "3"].map(
                      (numero) => (
                        <TouchableOpacity
                          key={numero}
                          style={styles.botonNumero}
                          onPress={() => agregarDigito(numero)}
                        >
                          <Text style={styles.textoNumero}>{numero}</Text>
                        </TouchableOpacity>
                      )
                    )}

                    <TouchableOpacity
                      style={styles.botonNumeroSecundario}
                      onPress={borrarDigito}
                      onLongPress={limpiarRespuesta}
                    >
                      <Text style={styles.textoNumeroSecundario}>⌫</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.botonNumero}
                      onPress={() => agregarDigito("0")}
                    >
                      <Text style={styles.textoNumero}>0</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.botonNumeroOk}
                      onPress={() => responder()}
                    >
                      <Text style={styles.textoNumeroOk}>OK</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {modo === "verdaderoFalso" && (
                <View style={styles.contenedorVF}>
                  <TouchableOpacity
                    style={styles.botonVerdadero}
                    onPress={() => responder(true)}
                  >
                    <Text style={styles.textoBotonPrincipal}>Verdadero</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.botonFalso}
                    onPress={() => responder(false)}
                  >
                    <Text style={styles.textoBotonPrincipal}>Falso</Text>
                  </TouchableOpacity>
                </View>
              )}

              {modo === "multipleChoice" && (
                <View style={styles.contenedorOpciones}>
                  {preguntaActual.opciones.map((opcion) => (
                    <TouchableOpacity
                      key={opcion}
                      style={styles.botonOpcionMultiple}
                      onPress={() => responder(opcion)}
                    >
                      <Text style={styles.textoOpcionMultiple}>{opcion}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <TouchableOpacity
                style={styles.botonSecundario}
                onPress={volverAlMenu}
              >
                <Text style={styles.textoBotonSecundario}>Volver al menú</Text>
              </TouchableOpacity>
            </ScrollView>
          </Animated.View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  if (pantalla === "resultado" && resultadoActual) {
    return (
      <LinearGradient
        colors={["#EEF2FF", "#DBEAFE", "#F8FAFC"]}
        style={styles.gradient}
      >
        <SafeAreaView style={styles.safeArea}>
          <Animated.View style={{ flex: 1, opacity: pantallaOpacidad }}>
            <ScrollView
              contentContainerStyle={styles.resultadoScrollContainer}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.resultadoHeaderCompacto}>
                <Text style={styles.confeti}>🎉 ✨ 🎊</Text>
                <Text style={styles.iconoResultado}>🏁</Text>
                <Text style={styles.tituloResultado}>Resultado final</Text>
              </View>

              <View style={styles.tarjetaResultadoCompacta}>
                <Text style={styles.resultadoMedalla}>
                  {resultadoActual.medalla}
                </Text>

                <Text style={styles.resultadoModo}>{resultadoActual.modo}</Text>

                <Text style={styles.resultadoPuntajeCompacto}>
                  {resultadoActual.puntaje}
                </Text>
                <Text style={styles.resultadoLabel}>puntos</Text>

                <View style={styles.statsGrid}>
                  <View style={styles.statBoxResultado}>
                    <Text style={styles.statValor}>
                      {resultadoActual.correctas}
                    </Text>
                    <Text style={styles.statLabel}>Correctas</Text>
                  </View>

                  <View style={styles.statBoxResultado}>
                    <Text style={styles.statValor}>
                      {resultadoActual.incorrectas}
                    </Text>
                    <Text style={styles.statLabel}>Incorrectas</Text>
                  </View>

                  <View style={styles.statBoxResultado}>
                    <Text style={styles.statValor}>
                      {resultadoActual.precision}%
                    </Text>
                    <Text style={styles.statLabel}>Precisión</Text>
                  </View>

                  <View style={styles.statBoxResultado}>
                    <Text style={styles.statValor}>
                      🔥 {resultadoActual.maxRacha}
                    </Text>
                    <Text style={styles.statLabel}>Racha máx.</Text>
                  </View>

                  <View style={styles.statBoxResultado}>
                    <Text style={styles.statValor}>
                      {resultadoActual.tiempoPromedio}s
                    </Text>
                    <Text style={styles.statLabel}>Promedio</Text>
                  </View>

                  <View style={styles.statBoxResultado}>
                    <Text style={styles.statValor}>
                      {resultadoActual.sinResponder}
                    </Text>
                    <Text style={styles.statLabel}>Sin responder</Text>
                  </View>
                </View>

                <Text style={styles.resultadoOperacionesCompacto}>
                  Operaciones intentadas: {resultadoActual.operaciones}
                </Text>

                <View style={styles.recomendacionCard}>
                  <Text style={styles.recomendacionTitulo}>Recomendación</Text>
                  <Text style={styles.recomendacionTexto}>
                    {resultadoActual.recomendacion}
                  </Text>
                </View>
              </View>

              <TouchableOpacity style={styles.botonPrincipal} onPress={iniciarJuego}>
                <Text style={styles.textoBotonPrincipal}>Jugar otra vez</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.botonSecundario} onPress={volverAlMenu}>
                <Text style={styles.textoBotonSecundario}>Volver al menú</Text>
              </TouchableOpacity>
            </ScrollView>
          </Animated.View>
        </SafeAreaView>
      </LinearGradient>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  menuContainer: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 40,
  },
  gameContainer: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 28,
    justifyContent: "flex-start",
  },
  resultadoScrollContainer: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 28,
    justifyContent: "center",
  },
  heroCard: {
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 28,
    padding: 24,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.9)",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  iconoTitulo: {
    fontSize: 42,
    textAlign: "center",
    marginBottom: 8,
  },
  iconoResultado: {
    fontSize: 32,
    textAlign: "center",
    marginBottom: 2,
  },
  titulo: {
    fontSize: 32,
    fontWeight: "900",
    textAlign: "center",
    color: "#172554",
  },
  tituloResultado: {
    fontSize: 28,
    fontWeight: "900",
    textAlign: "center",
    color: "#172554",
  },
  descripcion: {
    fontSize: 15,
    textAlign: "center",
    color: "#475569",
    marginTop: 8,
    lineHeight: 21,
  },
  card: {
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.9)",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  subtitulo: {
    fontSize: 17,
    fontWeight: "800",
    marginTop: 12,
    marginBottom: 10,
    color: "#1E293B",
  },
  seccionTitulo: {
    fontSize: 20,
    fontWeight: "900",
    color: "#172554",
    marginTop: 24,
    marginBottom: 10,
  },
  fila: {
    flexDirection: "row",
    gap: 8,
  },
  botonOpcion: {
    flex: 1,
    backgroundColor: "#E5E7EB",
    padding: 12,
    borderRadius: 16,
    alignItems: "center",
  },
  botonSeleccionado: {
    backgroundColor: "#2563EB",
  },
  textoBoton: {
    fontWeight: "800",
    color: "#111827",
    textAlign: "center",
  },
  textoBotonSeleccionado: {
    color: "white",
  },
  botonModo: {
    backgroundColor: "#F1F5F9",
    padding: 14,
    borderRadius: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  botonModoSeleccionado: {
    backgroundColor: "#DBEAFE",
    borderColor: "#2563EB",
  },
  textoBotonModo: {
    fontWeight: "800",
    color: "#334155",
    textAlign: "center",
  },
  textoBotonModoSeleccionado: {
    color: "#1D4ED8",
  },
  input: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 16,
    padding: 14,
    fontSize: 18,
    textAlign: "center",
    color: "#0F172A",
  },
  switchRow: {
    marginTop: 14,
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  switchTexto: {
    color: "#334155",
    fontWeight: "900",
  },
  switchEstado: {
    color: "#2563EB",
    fontWeight: "900",
  },
  botonPrincipal: {
    backgroundColor: "#2563EB",
    padding: 17,
    borderRadius: 18,
    alignItems: "center",
    marginTop: 14,
    shadowColor: "#2563EB",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  textoBotonPrincipal: {
    color: "white",
    fontSize: 18,
    fontWeight: "900",
  },
  botonInstrucciones: {
    backgroundColor: "#EFF6FF",
    padding: 14,
    borderRadius: 16,
    alignItems: "center",
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  textoInstrucciones: {
    color: "#1D4ED8",
    fontWeight: "900",
  },
  controlesAudio: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  botonAudio: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    padding: 12,
    borderRadius: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  textoAudio: {
    color: "#334155",
    fontWeight: "900",
    fontSize: 13,
  },
  botonSecundario: {
    padding: 15,
    borderRadius: 18,
    alignItems: "center",
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#2563EB",
    backgroundColor: "rgba(255,255,255,0.7)",
  },
  textoBotonSecundario: {
    color: "#2563EB",
    fontWeight: "900",
    fontSize: 16,
  },
  botonBorrar: {
    padding: 14,
    borderRadius: 16,
    alignItems: "center",
    marginTop: 12,
    backgroundColor: "#FEE2E2",
  },
  textoBotonBorrar: {
    color: "#B91C1C",
    fontWeight: "900",
  },
  resumen: {
    backgroundColor: "rgba(255,255,255,0.85)",
    marginTop: 18,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.9)",
  },
  resumenTitulo: {
    fontSize: 16,
    fontWeight: "900",
    color: "#172554",
    marginBottom: 8,
  },
  textoResumen: {
    fontSize: 15,
    marginBottom: 4,
    color: "#475569",
  },
  rankingCard: {
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 18,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rankingPosicion: {
    fontSize: 20,
    fontWeight: "900",
    color: "#2563EB",
    width: 38,
  },
  rankingTitulo: {
    fontWeight: "900",
    color: "#0F172A",
  },
  rankingDetalle: {
    color: "#64748B",
    fontSize: 13,
    marginTop: 2,
  },
  filtrosScroll: {
    marginBottom: 10,
  },
  filtroChip: {
    backgroundColor: "white",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    marginRight: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  filtroChipActivo: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  filtroTexto: {
    color: "#334155",
    fontWeight: "800",
    fontSize: 13,
  },
  filtroTextoActivo: {
    color: "white",
  },
  gameHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  info: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1E293B",
  },
  infoSecundaria: {
    fontSize: 14,
    color: "#64748B",
    marginTop: 2,
  },
  scorePill: {
    backgroundColor: "#172554",
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
    minWidth: 84,
  },
  scoreTexto: {
    color: "white",
    fontWeight: "900",
    fontSize: 22,
  },
  scoreLabel: {
    color: "#BFDBFE",
    fontSize: 12,
    fontWeight: "700",
  },
  progresoContenedor: {
    height: 10,
    backgroundColor: "#E2E8F0",
    borderRadius: 999,
    overflow: "hidden",
    marginBottom: 10,
  },
  progresoBarra: {
    height: "100%",
    backgroundColor: "#2563EB",
    borderRadius: 999,
  },
  statsLiveRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  statLivePill: {
    flex: 1,
    backgroundColor: "white",
    borderRadius: 16,
    padding: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  statLiveValor: {
    fontSize: 17,
    fontWeight: "900",
    color: "#0F172A",
  },
  statLiveLabel: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "700",
  },
  tiempoCard: {
    backgroundColor: "white",
    borderRadius: 18,
    padding: 12,
    marginTop: 2,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
  },
  tiempoCardUrgente: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FCA5A5",
  },
  tiempoTexto: {
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
  },
  tiempoTextoUrgente: {
    color: "#B91C1C",
  },
  tiempoDetalle: {
    marginTop: 2,
    fontSize: 12,
    color: "#64748B",
    fontWeight: "700",
  },
  operacionCard: {
    backgroundColor: "white",
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 14,
    marginVertical: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  cardCorrecta: {
    borderColor: "#22C55E",
    backgroundColor: "#F0FDF4",
  },
  cardIncorrecta: {
    borderColor: "#EF4444",
    backgroundColor: "#FEF2F2",
  },
  cardTimeout: {
    borderColor: "#F59E0B",
    backgroundColor: "#FFFBEB",
  },
  operacion: {
    fontSize: 38,
    fontWeight: "900",
    textAlign: "center",
    color: "#0F172A",
  },
  feedbackCard: {
    borderRadius: 18,
    padding: 12,
    marginBottom: 10,
    alignItems: "center",
  },
  feedbackCorrecto: {
    backgroundColor: "#DCFCE7",
  },
  feedbackIncorrecto: {
    backgroundColor: "#FEE2E2",
  },
  feedbackTimeout: {
    backgroundColor: "#FEF3C7",
  },
  feedbackTexto: {
    fontSize: 17,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  panelRespuesta: {
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 22,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  displayRespuesta: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    marginBottom: 10,
    alignItems: "center",
    minHeight: 52,
    justifyContent: "center",
  },
  textoDisplayRespuesta: {
    fontSize: 23,
    fontWeight: "900",
    color: "#0F172A",
  },
  textoDisplayPlaceholder: {
    color: "#94A3B8",
    fontSize: 18,
  },
  tecladoNumerico: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  botonNumero: {
    width: "31.5%",
    backgroundColor: "white",
    borderRadius: 15,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  textoNumero: {
    fontSize: 22,
    fontWeight: "900",
    color: "#0F172A",
  },
  botonNumeroSecundario: {
    width: "31.5%",
    backgroundColor: "#FEE2E2",
    borderRadius: 15,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#FCA5A5",
  },
  textoNumeroSecundario: {
    fontSize: 22,
    fontWeight: "900",
    color: "#B91C1C",
  },
  botonNumeroOk: {
    width: "31.5%",
    backgroundColor: "#2563EB",
    borderRadius: 15,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#2563EB",
  },
  textoNumeroOk: {
    fontSize: 21,
    fontWeight: "900",
    color: "white",
  },
  contenedorVF: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  botonVerdadero: {
    flex: 1,
    backgroundColor: "#16A34A",
    padding: 17,
    borderRadius: 18,
    alignItems: "center",
  },
  botonFalso: {
    flex: 1,
    backgroundColor: "#DC2626",
    padding: 17,
    borderRadius: 18,
    alignItems: "center",
  },
  contenedorOpciones: {
    gap: 12,
  },
  botonOpcionMultiple: {
    backgroundColor: "white",
    padding: 17,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
  },
  textoOpcionMultiple: {
    fontSize: 24,
    fontWeight: "900",
    color: "#0F172A",
  },
  resultadoHeaderCompacto: {
    alignItems: "center",
    marginBottom: 10,
  },
  confeti: {
    textAlign: "center",
    fontSize: 34,
    marginBottom: 2,
  },
  iconoResultado: {
    fontSize: 32,
    textAlign: "center",
    marginBottom: 2,
  },
  tituloResultado: {
    fontSize: 28,
    fontWeight: "900",
    textAlign: "center",
    color: "#172554",
  },
  tarjetaResultadoCompacta: {
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.9)",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  resultadoMedalla: {
    textAlign: "center",
    color: "#172554",
    fontWeight: "900",
    fontSize: 20,
    marginBottom: 6,
  },
  resultadoModo: {
    textAlign: "center",
    color: "#2563EB",
    fontWeight: "900",
    fontSize: 15,
    marginBottom: 6,
  },
  resultadoPuntajeCompacto: {
    textAlign: "center",
    color: "#172554",
    fontWeight: "900",
    fontSize: 44,
  },
  resultadoLabel: {
    textAlign: "center",
    color: "#64748B",
    fontWeight: "800",
    marginBottom: 14,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statBoxResultado: {
    width: "47%",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
  },
  statValor: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
  },
  statLabel: {
    color: "#64748B",
    fontWeight: "700",
    marginTop: 4,
    fontSize: 12,
  },
  resultadoOperacionesCompacto: {
    textAlign: "center",
    marginTop: 12,
    color: "#475569",
    fontWeight: "700",
  },
  recomendacionCard: {
    backgroundColor: "#EFF6FF",
    borderRadius: 18,
    padding: 14,
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  recomendacionTitulo: {
    fontWeight: "900",
    color: "#1D4ED8",
    marginBottom: 4,
  },
  recomendacionTexto: {
    color: "#334155",
    lineHeight: 19,
  },
  textoVacio: {
    color: "#64748B",
    textAlign: "center",
  },
  mejorPuntajeCard: {
    backgroundColor: "#DBEAFE",
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#93C5FD",
    alignItems: "center",
  },
  mejorPuntajeEmoji: {
    fontSize: 28,
    marginBottom: 4,
  },
  mejorPuntajeTexto: {
    fontSize: 18,
    fontWeight: "900",
    color: "#1E3A8A",
    textAlign: "center",
  },
  historialCard: {
    backgroundColor: "rgba(255,255,255,0.88)",
    borderRadius: 20,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.9)",
  },
  historialTitulo: {
    fontWeight: "900",
    fontSize: 16,
    marginBottom: 2,
    color: "#0F172A",
  },
  historialSubtitulo: {
    fontWeight: "800",
    color: "#2563EB",
    marginBottom: 8,
  },
  historialTexto: {
    color: "#475569",
    marginBottom: 3,
  },
  historialFecha: {
    color: "#94A3B8",
    fontSize: 12,
    marginTop: 4,
  },
});