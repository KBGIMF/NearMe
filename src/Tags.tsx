import { useState } from "react";
import { X } from "lucide-react";
import { splitTags } from "./domain";

export function Tags({
  value = [],
  onChange,
}: {
  value?: string[];
  onChange: (tags: string[]) => void;
}) {
  const [text, setText] = useState(value.join("，"));
  const [previous, setPrevious] = useState(value);
  if (value.join(",") !== previous.join(",")) {
    setPrevious(value);
    setText(value.join("，"));
  }
  function change(input: string) {
    const tags = splitTags(input);
    if (
      tags.length > Math.max(value.length, 12) ||
      tags.some((t) => t.length > 18)
    )
      return;
    setText(input);
    setPrevious(tags);
    onChange(tags);
  }
  return (
    <div className="tagEditor">
      <label>
        标签（用逗号分隔）
        <input
          aria-label="标签"
          value={text}
          placeholder="周末，约会，适合下雨天"
          onChange={(e) => change(e.target.value)}
          maxLength={240}
        />
      </label>
      <small>每个标签最多 18 字，最多 12 个</small>
      {value.length > 0 && (
        <div className="tagList">
          {value.map((tag) => (
            <button
              key={tag}
              aria-label={"移除标签 " + tag}
              onClick={() => change(value.filter((t) => t !== tag).join("，"))}
            >
              #{tag} <X size={13} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
