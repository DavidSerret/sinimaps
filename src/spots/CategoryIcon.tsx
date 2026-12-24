/**
 * Icono de una categoria, por su nombre guardado.
 *
 * Un `switch` explicito en vez de `import * as lucide` con acceso dinamico. El
 * acceso dinamico impide el tree-shaking y arrastraria el paquete entero de
 * lucide al bundle (miles de iconos) para usar unos pocos.
 *
 * Devuelve JSX directamente en lugar de resolver el componente a una variable
 * y renderizarlo como `<Icon />`: esa forma dispara `react-hooks/static-
 * components`, porque el linter no puede saber que el valor siempre es una
 * constante de modulo.
 *
 * El precio es que anadir una categoria con un icono nuevo exige anadir aqui su
 * caso. Si no esta, cae en `MapPin`, que es un fallback correcto.
 */
import {
  Camera,
  Coffee,
  Dumbbell,
  GraduationCap,
  Hotel,
  Landmark,
  MapPin,
  Martini,
  ShoppingBag,
  TrainFront,
  Trees,
  Utensils,
} from 'lucide-react'

interface CategoryIconProps {
  /** Nombre guardado en la categoria, por ejemplo `Utensils`. */
  name: string | undefined
  className?: string
}

export function CategoryIcon({ name, className }: CategoryIconProps) {
  switch (name) {
    case 'Utensils':
      return <Utensils aria-hidden className={className} />
    case 'Coffee':
      return <Coffee aria-hidden className={className} />
    case 'Martini':
      return <Martini aria-hidden className={className} />
    case 'Hotel':
      return <Hotel aria-hidden className={className} />
    case 'Landmark':
      return <Landmark aria-hidden className={className} />
    case 'Trees':
      return <Trees aria-hidden className={className} />
    case 'ShoppingBag':
      return <ShoppingBag aria-hidden className={className} />
    case 'TrainFront':
      return <TrainFront aria-hidden className={className} />
    case 'GraduationCap':
      return <GraduationCap aria-hidden className={className} />
    case 'Camera':
      return <Camera aria-hidden className={className} />
    case 'Dumbbell':
      return <Dumbbell aria-hidden className={className} />
    default:
      return <MapPin aria-hidden className={className} />
  }
}
