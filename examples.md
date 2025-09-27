# Ruby Browser Terminal Examples

## Basic Ruby Features

### Variables and Data Types
```ruby
name = "Ruby"
version = 3.4
active = true
languages = ["Ruby", "JavaScript", "Python"]
```

### JSON Operations
```ruby
# Hash to JSON
data = { name: "Ruby", version: "3.4", features: ["WebAssembly", "Browser"] }
data.to_json

# Parse JSON string
json_str = '{"hello": "world", "number": 42}'
JSON.parse(json_str)
```

### Array Methods
```ruby
numbers = [1, 2, 3, 4, 5]
numbers.map { |n| n * 2 }
numbers.select { |n| n.even? }
numbers.reject { |n| n.odd? }
numbers.sum
```

### String Methods
```ruby
text = "Hello Ruby WebAssembly"
text.upcase
text.downcase
text.split(" ")
text.gsub("Ruby", "Amazing Ruby")
```

### Class and Object Methods
```ruby
class Person
  attr_accessor :name, :age

  def initialize(name, age)
    @name = name
    @age = age
  end

  def introduce
    "Hi, I'm #{@name} and I'm #{@age} years old"
  end

  def as_json
    { name: @name, age: @age, type: "Person" }
  end
end

person = Person.new("Alice", 30)
person.introduce
person.as_json.to_json
```

### Date and Time
```ruby
require 'date'
now = Time.now
now.strftime("%Y-%m-%d %H:%M:%S")

today = Date.today
today.strftime("%A, %B %d, %Y")
```

### Regular Expressions
```ruby
email = "user@example.com"
email.match?(/\A[\w+\-.]+@[a-z\d\-]+(\.[a-z\d\-]+)*\.[a-z]+\z/i)

text = "The year is 2024"
text.scan(/\d+/)
```

### Enumerable Methods
```ruby
(1..10).to_a
(1..100).select(&:even?).take(5)
%w[apple banana cherry].map(&:upcase)
```

### Advanced Ruby Features
```ruby
# Proc and Lambda
square = proc { |x| x ** 2 }
square.call(5)

double = lambda { |x| x * 2 }
double.call(10)
