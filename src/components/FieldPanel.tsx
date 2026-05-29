import { useMemo } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, X, ChevronDown } from 'lucide-react';
import { usePivotStore } from '@/store/usePivotStore';
import type { DraggableField, DropZoneType, AggregateFunc } from '@/types';

interface SortableItemProps {
  id: string;
  name: string;
  dataType: string;
  onRemove?: () => void;
  showAggregate?: boolean;
  aggregateFunc?: AggregateFunc;
  onAggregateChange?: (func: AggregateFunc) => void;
}

function SortableItem({
  id,
  name,
  dataType,
  onRemove,
  showAggregate,
  aggregateFunc = 'sum',
  onAggregateChange,
}: SortableItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'integer':
      case 'float':
        return 'text-amber-400';
      case 'text':
        return 'text-blue-400';
      case 'boolean':
        return 'text-emerald-400';
      default:
        return 'text-slate-400';
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="
        flex items-center gap-2 px-3 py-2 mb-1.5
        bg-slate-700/50 rounded-lg border border-slate-600
        hover:bg-slate-700 transition-colors
      "
    >
      <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing">
        <GripVertical className="w-4 h-4 text-slate-500" />
      </div>
      
      <span className="flex-1 text-sm font-medium text-slate-200 truncate">
        {name}
      </span>

      {showAggregate && (
        <div className="relative">
          <select
            value={aggregateFunc}
            onChange={(e) => onAggregateChange?.(e.target.value as AggregateFunc)}
            className="
              bg-slate-800 text-xs text-slate-300 rounded px-2 py-1
              border border-slate-600 focus:outline-none focus:border-blue-500
              appearance-none pr-6 cursor-pointer
            "
          >
            <option value="sum">求和</option>
            <option value="count">计数</option>
            <option value="avg">平均值</option>
            <option value="median">中位数</option>
          </select>
          <ChevronDown className="w-3 h-3 absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
        </div>
      )}

      <span className={`text-xs font-mono ${getTypeColor(dataType)}`}>
        {dataType}
      </span>

      {onRemove && (
        <button
          onClick={onRemove}
          className="p-0.5 rounded hover:bg-slate-600 text-slate-400 hover:text-red-400 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

interface DropZoneProps {
  title: string;
  type: DropZoneType;
  fields: DraggableField[];
  onDrop: (field: DraggableField) => void;
  onRemove: (id: string) => void;
  onReorder: (oldIndex: number, newIndex: number) => void;
  onAggregateChange?: (fieldId: string, func: AggregateFunc) => void;
  isOver?: boolean;
}

function DropZone({
  title,
  type,
  fields,
  onDrop,
  onRemove,
  onReorder,
  onAggregateChange,
  isOver,
}: DropZoneProps) {
  const showAggregate = type === 'values';

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const fieldData = e.dataTransfer.getData('application/json');
    if (fieldData) {
      const field = JSON.parse(fieldData) as DraggableField;
      onDrop(field);
    }
  };

  return (
    <div
      className={`
        p-4 rounded-xl border-2 border-dashed transition-all duration-200
        ${isOver ? 'border-blue-500 bg-blue-500/10' : 'border-slate-700 bg-slate-800/30'}
      `}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
        {title}
      </h3>
      <div className="min-h-[60px]">
        {fields.length === 0 ? (
          <div className="text-sm text-slate-500 text-center py-4">
            拖拽字段到此处
          </div>
        ) : (
          <SortableContext
            items={fields.map(f => f.id)}
            strategy={verticalListSortingStrategy}
          >
            {fields.map((field, index) => (
              <SortableItem
                key={field.id}
                id={field.id}
                name={field.name}
                dataType={field.dataType}
                onRemove={() => onRemove(field.id)}
                showAggregate={showAggregate}
                aggregateFunc={(field as any).aggregateFunc}
                onAggregateChange={(func) => {
                  onAggregateChange?.(field.id, func);
                }}
              />
            ))}
          </SortableContext>
        )}
      </div>
    </div>
  );
}

export function FieldPanel() {
  const {
    dataFrame,
    rowFields,
    columnFields,
    valueFields,
    setRowFields,
    setColumnFields,
    setValueFields,
  } = usePivotStore();

  const availableFields = useMemo((): DraggableField[] => {
    if (!dataFrame) return [];
    
    const usedFieldIds = new Set([
      ...rowFields,
      ...columnFields,
      ...valueFields.map(v => v.field),
    ]);

    return dataFrame.columns
      .filter(col => !usedFieldIds.has(col.name))
      .map(col => ({
        id: col.name,
        name: col.name,
        dataType: col.data_type,
      }));
  }, [dataFrame, rowFields, columnFields, valueFields]);

  const rowFieldObjects: DraggableField[] = useMemo(() => {
    return rowFields.map(name => {
      const col = dataFrame?.columns.find(c => c.name === name);
      return {
        id: name,
        name,
        dataType: col?.data_type || 'text',
      };
    });
  }, [rowFields, dataFrame]);

  const columnFieldObjects: DraggableField[] = useMemo(() => {
    return columnFields.map(name => {
      const col = dataFrame?.columns.find(c => c.name === name);
      return {
        id: name,
        name,
        dataType: col?.data_type || 'text',
      };
    });
  }, [columnFields, dataFrame]);

  const valueFieldObjects: (DraggableField & { aggregateFunc: AggregateFunc })[] = useMemo(() => {
    return valueFields.map(vf => {
      const col = dataFrame?.columns.find(c => c.name === vf.field);
      return {
        id: vf.field,
        name: vf.field,
        dataType: col?.data_type || 'float',
        aggregateFunc: vf.aggregate_func,
      };
    });
  }, [valueFields, dataFrame]);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor)
  );

  const handleDragStart = (_event: DragStartEvent) => {
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over) return;

    const activeId = active.id.toString();
    const overId = over.id.toString();

    const updateFields = (type: DropZoneType) => {
      const current = type === 'rows' ? rowFields : 
                     type === 'columns' ? columnFields : 
                     valueFields.map(v => v.field);
      const oldIndex = current.indexOf(activeId);
      const newIndex = current.indexOf(overId);

      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        if (type === 'rows') {
          const newArray = arrayMove(rowFields, oldIndex, newIndex);
          setRowFields(newArray);
        } else if (type === 'columns') {
          const newArray = arrayMove(columnFields, oldIndex, newIndex);
          setColumnFields(newArray);
        } else {
          setValueFields(
            arrayMove(valueFields, oldIndex, newIndex)
          );
        }
      }
    };

    if (rowFields.includes(activeId)) {
      updateFields('rows');
    } else if (columnFields.includes(activeId)) {
      updateFields('columns');
    } else if (valueFields.some(v => v.field === activeId)) {
      updateFields('values');
    }
  };

  const handleFieldDragStart = (e: React.DragEvent, field: DraggableField) => {
    e.dataTransfer.setData('application/json', JSON.stringify(field));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropToZone = (type: DropZoneType) => (field: DraggableField) => {
    const currentFields = type === 'rows' ? rowFields :
                           type === 'columns' ? columnFields :
                           valueFields.map(v => v.field);
    
    if (currentFields.includes(field.id)) return;

    if (type === 'rows') {
      setRowFields([...rowFields, field.id]);
    } else if (type === 'columns') {
      setColumnFields([...columnFields, field.id]);
    } else {
      setValueFields([...valueFields, {
        field: field.id,
        aggregate_func: 'sum',
      }]);
    }
  };

  const handleRemoveFromZone = (type: DropZoneType) => (id: string) => {
    if (type === 'rows') {
      setRowFields(rowFields.filter(f => f !== id));
    } else if (type === 'columns') {
      setColumnFields(columnFields.filter(f => f !== id));
    } else {
      setValueFields(valueFields.filter(v => v.field !== id));
    }
  };

  const handleReorder = (type: DropZoneType) => (oldIndex: number, newIndex: number) => {
    if (type === 'rows') {
      setRowFields(arrayMove(rowFields, oldIndex, newIndex));
    } else if (type === 'columns') {
      setColumnFields(arrayMove(columnFields, oldIndex, newIndex));
    } else {
      setValueFields(arrayMove(valueFields, oldIndex, newIndex));
    }
  };

  const handleAggregateChange = (fieldId: string, func: AggregateFunc) => {
    setValueFields(
      valueFields.map(v =>
        v.field === fieldId ? { ...v, aggregate_func: func } : v
      )
    );
  };

  if (!dataFrame) {
    return (
      <div className="text-center text-slate-500 py-8">
        请先上传CSV文件
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-4">
      <div>
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
          可用字段
        </h3>
        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
          {availableFields.map(field => (
            <div
              key={field.id}
              draggable
              onDragStart={(e) => handleFieldDragStart(e, field)}
              className="
                flex items-center gap-2 px-3 py-2
                bg-slate-700/30 rounded-lg border border-slate-700
                hover:bg-slate-700/60 cursor-grab active:cursor-grabbing
                transition-colors
              "
            >
              <GripVertical className="w-4 h-4 text-slate-500" />
              <span className="flex-1 text-sm text-slate-300 truncate">
                {field.name}
              </span>
              <span className="text-xs text-slate-500 font-mono">
                {field.dataType}
              </span>
            </div>
          ))}
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex-1 space-y-4 overflow-y-auto">
          <DropZone
            title="行 (Rows)"
            type="rows"
            fields={rowFieldObjects}
            onDrop={handleDropToZone('rows')}
            onRemove={handleRemoveFromZone('rows')}
            onReorder={handleReorder('rows')}
          />
          <DropZone
            title="列 (Columns)"
            type="columns"
            fields={columnFieldObjects}
            onDrop={handleDropToZone('columns')}
            onRemove={handleRemoveFromZone('columns')}
            onReorder={handleReorder('columns')}
          />
          <DropZone
            title="值 (Values)"
            type="values"
            fields={valueFieldObjects as any}
            onDrop={handleDropToZone('values')}
            onRemove={handleRemoveFromZone('values')}
            onReorder={handleReorder('values')}
            onAggregateChange={handleAggregateChange}
          />
        </div>

        <DragOverlay>
          {null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
