import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import './Input.css';
 
interface InputProps extends ComponentPropsWithoutRef<'input'> {
  invalid?: boolean;
}
 
export const Input = forwardRef<HTMLInputElement, InputProps>(({
  className,
  invalid = false,
  ...rest
}, ref) => {
  const classes: string[] = ['input'];
  if (invalid) {
    classes.push('input--invalid');
  }
  if (className !== undefined) {
    classes.push(className);
  }
  return (
    <input
      ref={ref}
      className={classes.join(' ')}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
});

Input.displayName = 'Input';
