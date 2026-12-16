import { Text, TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import * as React from 'react';
import { View } from 'react-native';

/** Set by admin screens: cards drop the border, shadow and outer padding so they sit like iOS grouped lists. */
export const CompactCardContext = React.createContext(false);

const stripBorder = (className?: string) =>
  className?.split(/\s+/).filter((c) => c !== 'border' && c !== 'border-border').join(' ');

function Card({ className, ...props }: React.ComponentProps<typeof View> & React.RefAttributes<View>) {
  const compact = React.useContext(CompactCardContext);
  return (
    <TextClassContext.Provider value="text-card-foreground">
      <View
        className={cn(
          compact
            ? 'bg-card flex flex-col gap-0 overflow-hidden rounded-2xl'
            : 'bg-card border-border flex flex-col gap-6 rounded-xl border py-6 shadow-sm shadow-black/5',
          compact ? stripBorder(className) : className
        )}
        {...props}
      />
    </TextClassContext.Provider>
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<typeof View> & React.RefAttributes<View>) {
  const compact = React.useContext(CompactCardContext);
  return <View className={cn(compact ? 'flex flex-col gap-1.5 px-4 pt-4' : 'flex flex-col gap-1.5 px-6', className)} {...props} />;
}

function CardTitle({
  className,
  ref,
  ...props
}: React.ComponentProps<typeof Text> & React.RefAttributes<typeof Text>) {

  return (
    <Text
      ref={ref}
      role="heading"
      aria-level={3}
      className={cn('font-semibold leading-none', className)}
      {...props}
    />
  );
}

function CardDescription({
  className,
  ...props
}: React.ComponentProps<typeof Text> & React.RefAttributes<typeof Text>) {
  return <Text className={cn('text-muted-foreground text-sm', className)} {...props} />;
}

function CardContent({ className, ...props }: React.ComponentProps<typeof View> & React.RefAttributes<View>) {
  const compact = React.useContext(CompactCardContext);
  return <View className={cn(compact ? 'px-4 py-4' : 'px-6', className)} {...props} />;
}

function CardFooter({ className, ...props }: React.ComponentProps<typeof View> & React.RefAttributes<View>) {
  const compact = React.useContext(CompactCardContext);
  return <View className={cn(compact ? 'flex flex-row items-center px-4 pb-4' : 'flex flex-row items-center px-6', className)} {...props} />;
}

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
